import fs from 'node:fs';
import path from 'node:path';

/**
 * The SQL in server/db/ can't run here (no Postgres in CI), so these check
 * that the files agree with each other and with the Supabase store:
 * building from scratch (schema.sql) gives the same tables as the
 * migration, reset.sql removes all of them, and every table and column the
 * store uses exists.
 */

const dbDir = path.join(__dirname, '..', '..', 'db');
const read = (name: string) => fs.readFileSync(path.join(dbDir, name), 'utf8').replace(/\r\n/g, '\n');

const schema = read('schema.sql');
const reset = read('reset.sql');
const migration144 = read('migration_144_course_tables.sql');
const store = fs.readFileSync(path.join(__dirname, '..', 'data', 'supabase-store.ts'), 'utf8');

const NEW_TABLES = ['syllabi', 'grade_weights', 'course_policies', 'course_checkins', 'week_hours'];
/** The #144 tables still in use; the others were removed (migration_remove_unused_tables.sql). */
const KEPT_TABLES = ['course_checkins', 'week_hours'];
const REMOVED_TABLES = ['syllabi', 'grade_weights', 'course_policies'];
const cleanup = read('migration_remove_unused_tables.sql');

/** The text between `create table <name> (` and its closing `);`, without comments. */
function tableBody(sql: string, table: string): string | null {
  const match = new RegExp(`create table (?:if not exists )?${table} \\(([\\s\\S]*?)\\n\\);`).exec(sql);
  if (!match) return null;
  return match[1]
    .split('\n')
    .map((line) => line.replace(/--.*$/, '').trim())
    .filter(Boolean)
    .join('\n');
}

/** Every table schema.sql creates. */
function tablesIn(sql: string): string[] {
  return [...sql.matchAll(/create table (?:if not exists )?("?\w+"?) \(/g)].map((m) => m[1]);
}

describe('SQL file line endings', () => {
  it.each(['\n', '\r\n'])('reads %j line endings without weakening transaction checks', (ending) => {
    const migration = '-- A migration.\nbegin;\nselect 1;\ncommit;\n';
    const transaction = /^(--.*\n|\s)*begin;[\s\S]*commit;$/;
    const fileRead = jest.spyOn(fs, 'readFileSync');
    try {
      fileRead.mockReturnValueOnce(migration.replace(/\n/g, ending));
      const complete = read('migration_144_course_tables.sql');
      expect(complete).toBe(migration);
      expect(complete.trim()).toMatch(transaction);

      fileRead.mockReturnValueOnce(migration.replace('commit;\n', '').replace(/\n/g, ending));
      expect(read('migration_144_course_tables.sql').trim()).not.toMatch(transaction);
    } finally {
      fileRead.mockRestore();
    }
  });
});

describe('migration_144_course_tables.sql (#144)', () => {
  it.each(NEW_TABLES)('creates %s, safe to run twice', (table) => {
    expect(migration144).toMatch(new RegExp(`create table if not exists ${table} \\(`));
  });

  it('runs in one transaction', () => {
    expect(migration144.trim()).toMatch(/^(--.*\n|\s)*begin;[\s\S]*commit;$/);
  });

  it('does not touch the tables that hold data already', () => {
    for (const table of ['semester', 'courses', 'tasks', 'reviews', '"user"', 'enrollments']) {
      expect(migration144).not.toMatch(new RegExp(`(alter|drop|truncate|delete from|update|insert into) (table )?${table}\\b`, 'i'));
    }
  });

  it.each(NEW_TABLES)('turns Row Level Security on for %s', (table) => {
    expect(migration144).toMatch(new RegExp(`alter table ${table}\\s+enable row level security;`));
  });

  it('only lets the server call replace_grade_weights, not the public key', () => {
    expect(migration144).toMatch(/revoke execute on function replace_grade_weights\(text, jsonb\) from public, anon, authenticated;/);
    expect(migration144).toMatch(/grant execute on function replace_grade_weights\(text, jsonb\) to service_role;/);
  });

  it('pins the function search_path, as Supabase advises', () => {
    expect(migration144).toMatch(/function replace_grade_weights[\s\S]*?set search_path = public/);
  });
});

describe('schema.sql builds the same database from scratch', () => {
  it.each(KEPT_TABLES)('defines %s exactly as the migration does', (table) => {
    const fromScratch = tableBody(schema, table);
    expect(fromScratch).not.toBeNull();
    expect(fromScratch).toBe(tableBody(migration144, table));
  });

  it.each(KEPT_TABLES)('turns Row Level Security on for %s', (table) => {
    expect(schema).toMatch(new RegExp(`alter table ${table}\\s+enable row level security;`));
  });
});

describe('reset.sql', () => {
  it('drops every table schema.sql creates, so a rebuild starts clean', () => {
    const dropped = [...reset.matchAll(/drop table if exists ([^;]+);/g)].flatMap((m) =>
      m[1].split(',').map((name) => name.trim())
    );
    for (const table of tablesIn(schema)) {
      expect(dropped).toContain(table);
    }
  });

  it('drops the course details before courses and "user", which they point at', () => {
    // Only the drop statements count, not the comments that mention the tables.
    const drops = [...reset.matchAll(/^drop table if exists [^;]+;/gm)].map((m) => m[0]).join('\n');
    const order = (name: string) => drops.search(new RegExp(`[ ,]${name.replace(/"/g, '"')}[,;]`));
    for (const table of KEPT_TABLES) {
      expect(order(table)).toBeGreaterThan(-1);
      expect(order(table)).toBeLessThan(order('courses'));
      expect(order(table)).toBeLessThan(order('"user"'));
    }
  });
});

describe('the Supabase store and the SQL agree', () => {
  it('uses only tables that schema.sql creates', () => {
    const used = [...store.matchAll(/\.from\('(\w+)'\)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const table of new Set(used)) {
      expect(tablesIn(schema)).toContain(table);
    }
  });

  it.each([
    ['course_checkins', ['user_id', 'course_id', 'answer', 'answered_at']],
    ['week_hours', ['user_id', 'week', 'hours']],
    ['student_settings', ['user_id', 'weekly_capacity', 'semester_start_date', 'semester_weeks']],
  ])('%s has every column the store reads or writes', (table, columns) => {
    const body = tableBody(schema, table) ?? '';
    for (const column of columns) {
      expect(body).toMatch(new RegExp(`^${column}\\s`, 'm'));
    }
  });

  it('the conflict targets the store upserts on are each a primary key', () => {
    expect(tableBody(schema, 'course_checkins')).toMatch(/primary key \(user_id, course_id\)/);
    expect(tableBody(schema, 'week_hours')).toMatch(/primary key \(user_id, week\)/);
  });

  it('has no column or rule the card and the AI screens did not ask for', () => {
    // types.ts: a field that no function uses and no screen draws does not belong yet.
    expect(schema).not.toMatch(/grade_weights_name_once|read_at/);
    expect(migration144).not.toMatch(/grade_weights_name_once|read_at/);
  });

  it('every database function the store calls is in schema.sql and in a migration file', () => {
    // A function in schema.sql alone is only made when the database is built
    // from scratch; an existing database gets it from a migration. add_student_tasks
    // was missing from the hosted database for exactly this reason.
    const migrations = fs
      .readdirSync(dbDir)
      .filter((name) => name.startsWith('migration'))
      .map((name) => read(name))
      .join('\n');
    const called = [...new Set([...store.matchAll(/\.rpc\('(\w+)'/g)].map((m) => m[1]))];
    expect(called.length).toBeGreaterThan(0);
    for (const fn of called) {
      expect(schema).toMatch(new RegExp(`create or replace function ${fn}\\(`));
      expect(migrations).toMatch(new RegExp(`create or replace function ${fn}\\(`));
    }
  });

  it('every database function in schema.sql is dropped by reset.sql', () => {
    for (const [, fn] of schema.matchAll(/create or replace function (\w+)\(/g)) {
      expect(reset).toMatch(new RegExp(`drop function if exists ${fn}\\(`));
    }
  });

  it('the check-in answers match the code', () => {
    expect(tableBody(schema, 'course_checkins')).toMatch(/check \(answer in \('on-schedule', 'changed', 'none-of-these'\)\)/);
  });

  it('the week hours limits match the code: weeks 1 to the longest semester (30, #320), hours 1 to 80', () => {
    expect(tableBody(schema, 'week_hours')).toMatch(/check \(week between 1 and 30\)/);
    expect(tableBody(schema, 'week_hours')).toMatch(/check \(hours between 1 and 80\)/);
  });
});

// The upgrade and a fresh database must give the same student-owned data model.
describe('student semester migration', () => {
  const migration = read('migration_own_semester.sql');
  it('runs in one transaction and removes only ownerless tasks', () => {
    expect(migration.trim()).toMatch(/^(--.*\n|\s)*begin;[\s\S]*commit;$/);
    expect(migration).toContain('delete from tasks where user_id is null;');
    expect(migration).toContain('add column if not exists user_id');
    expect(migration).toContain('drop constraint if exists tasks_pkey');
    expect(migration).not.toMatch(/delete from (reviews|courses|enrollments)/i);
    expect(migration).toContain('primary key (user_id, id)');
    expect(tableBody(schema, 'tasks')).toContain('primary key (user_id, id)');
    expect(schema).toContain('foreign key (user_id) references "user" (id) on delete cascade');
  });
  it('creates the same private student settings from scratch or on upgrade', () => {
    expect(tableBody(schema, 'student_settings')).toBe(tableBody(migration, 'student_settings'));
    expect(migration).toContain('alter table student_settings enable row level security;');
    expect(schema).toContain('alter table student_settings enable row level security;');
    expect(reset).toContain('student_settings');
  });
  it('adds the semester start date to student settings on upgrade (#259)', () => {
    const start = read('migration_259_semester_start.sql');
    expect(start.trim()).toMatch(/^(--.*\n|\s)*begin;[\s\S]*commit;$/);
    expect(start).toContain('alter table student_settings add column if not exists semester_start_date date;');
    expect(tableBody(schema, 'student_settings')).toMatch(/^semester_start_date\s/m);
    expect(tableBody(migration, 'student_settings')).toMatch(/^semester_start_date\s/m);
  });
  it('adds the semester length and widens every week to 30 on upgrade (#320)', () => {
    const weeks = read('migration_320_semester_weeks.sql');
    expect(weeks.trim()).toMatch(/^(--.*\n|\s)*begin;[\s\S]*commit;$/);
    expect(weeks).toContain('alter table student_settings add column if not exists semester_weeks int not null default 15;');
    expect(weeks).toContain('check (semester_weeks between 1 and 30)');
    for (const [table, column] of [['tasks', 'due_week'], ['week_hours', 'week'], ['calendar_imports', 'due_week']]) {
      expect(weeks).toContain(`alter table ${table} drop constraint if exists ${table}_${column}_check;`);
      expect(weeks).toContain(`alter table ${table} add constraint ${table}_${column}_check check (${column} between 1 and 30);`);
      expect(tableBody(schema, table)).toContain(`check (${column} between 1 and 30)`);
    }
    expect(tableBody(schema, 'student_settings')).toMatch(/^semester_weeks\s+int not null default 15 check \(semester_weeks between 1 and 30\)/m);
    expect(tableBody(migration, 'student_settings')).toMatch(/^semester_weeks\s/m);
  });
  it('uses the same atomic sample function with student locking and restricted access', () => {
    const fn = (sql: string) => /create or replace function load_sample_semester[\s\S]*?\$\$;/.exec(sql)?.[0];
    expect(fn(schema)).toBeDefined();
    expect(fn(schema)).toBe(fn(migration));
    expect(migration).toContain('where id = p_user_id for update');
    expect(migration).toContain('values (p_user_id, p_weekly_capacity)');
    expect(migration).toContain('on conflict (user_id) do nothing;');
    expect(migration).toContain('from enrollments where user_id = p_user_id');
    expect(migration).toContain('from tasks where user_id = p_user_id');
    expect(migration).toContain('revoke execute on function load_sample_semester(text, text[], jsonb, numeric) from public, anon, authenticated;');
    expect(reset).toContain('drop function if exists load_sample_semester(text, text[], jsonb, numeric);');
    expect(read('seed.sql')).not.toMatch(/insert into tasks/i);
  });
});

describe('course catalog migration', () => {
  const migration = read('migration_course_catalog.sql');
  it('backfills and enforces code identity transactionally without deleting or merging courses', () => {
    expect(migration.trim()).toMatch(/^(--.*\n|\s)*begin;[\s\S]*commit;$/);
    expect(migration).toContain('add column if not exists code_key text');
    expect(migration).toContain("regexp_replace(upper(code), '[[:space:]._-]', '', 'g')");
    expect(migration).toContain('create unique index if not exists courses_code_key_unique on courses (code_key)');
    expect(schema).toContain('create unique index courses_code_key_unique on courses (code_key)');
    expect(migration).not.toMatch(/delete from|drop table|truncate/i);
    expect(tableBody(schema, 'courses')).toContain('code_key');
  });
  it.each(['search_course_catalog', 'create_catalog_course'])('defines %s identically for upgrades and fresh databases', name => {
    const fn = (sql: string) => new RegExp(`create or replace function ${name}[\\s\\S]*?\\$\\$;`).exec(sql)?.[0];
    expect(fn(schema)).toBeDefined();
    expect(fn(schema)).toBe(fn(migration));
    expect(migration).toMatch(new RegExp(`revoke execute on function ${name}[^;]+from public, anon, authenticated;`));
    expect(reset).toContain(`drop function if exists ${name}`);
  });
  it('handles uniqueness collisions and enrolls only after a successful insert', () => {
    expect(migration).toContain('exception when unique_violation then');
    expect(migration).toContain('where c.code_key = p_code_key');
    expect(migration).toContain("candidate := p_id_base || '-' || suffix");
    expect(migration).toContain('insert into enrollments (user_id, course_id) values (p_user_id, saved.id)');
  });
  it('matches route length limits and uses bounded literal search with deterministic priority', () => {
    for (const sql of [schema, migration]) {
      expect(sql).toContain('char_length(btrim(code)) between 1 and 40');
      expect(sql).toContain('char_length(btrim(name)) between 1 and 200');
      expect(sql).toContain('limit 10;');
      expect(sql).toContain("p_code_query <> '' and c.code_key = p_code_query then 0");
      expect(sql).toContain('starts_with(c.code_key, p_code_query) then 1');
      expect(sql).toContain('strpos(lower(c.name), lower(p_name_query))');
    }
  });
});

describe('migration_164_calendar_link.sql (#164)', () => {
  const migration164 = read('migration_164_calendar_link.sql');

  it('creates calendar_links, safe to run twice, in one transaction', () => {
    expect(migration164).toMatch(/create table if not exists calendar_links \(/);
    expect(migration164.trim()).toMatch(/^(--.*\n|\s)*begin;[\s\S]*commit;$/);
  });

  it('touches no other table', () => {
    for (const table of ['semester', 'courses', 'tasks', 'reviews', '"user"', 'enrollments', 'week_hours']) {
      expect(migration164).not.toMatch(new RegExp(`(alter|drop|truncate|delete from|update|insert into) (table )?${table}\\b`, 'i'));
    }
  });

  it('keeps one link per student, deleted with the student, and only https', () => {
    const body = tableBody(migration164, 'calendar_links') ?? '';
    expect(body).toMatch(/user_id\s+text primary key references "user" \("id"\) on delete cascade/);
    expect(body).toMatch(/url\s+text not null check \(url like 'https:\/\/%'\)/);
  });

  it('turns Row Level Security on, so the public key cannot read the secret link', () => {
    expect(migration164).toMatch(/alter table calendar_links\s+enable row level security;/);
    expect(schema).toMatch(/alter table calendar_links\s+enable row level security;/);
  });

  it('schema.sql defines calendar_links exactly as the migration does', () => {
    expect(tableBody(schema, 'calendar_links')).not.toBeNull();
    expect(tableBody(schema, 'calendar_links')).toBe(tableBody(migration164, 'calendar_links'));
  });

  it('reset.sql drops it before "user", which it points at', () => {
    const drops = [...reset.matchAll(/^drop table if exists [^;]+;/gm)].map((m) => m[0]).join('\n');
    expect(drops.search(/[ ,]calendar_links[,;]/)).toBeGreaterThan(-1);
    expect(drops.search(/[ ,]calendar_links[,;]/)).toBeLessThan(drops.search(/[ ,]"user"[,;]/));
  });

  it('has every column the Supabase store reads or writes', () => {
    const body = tableBody(schema, 'calendar_links') ?? '';
    for (const column of ['user_id', 'url', 'saved_at']) {
      expect(body).toMatch(new RegExp(`^${column}\\s`, 'm'));
    }
    expect(store).toMatch(/from\('calendar_links'\)/);
  });
});

describe('migration_165_calendar_imports.sql (#165)', () => {
  const migration165 = read('migration_165_calendar_imports.sql');

  it('creates calendar_imports, safe to run twice, in one transaction', () => {
    expect(migration165).toMatch(/create table if not exists calendar_imports \(/);
    expect(migration165.trim()).toMatch(/^(--.*\n|\s)*begin;[\s\S]*commit;$/);
  });

  it('does not touch tasks or any other table', () => {
    for (const table of ['semester', 'courses', 'tasks', 'reviews', '"user"', 'enrollments', 'calendar_links']) {
      expect(migration165).not.toMatch(new RegExp(`(alter|drop|truncate|delete from|update|insert into) (table )?${table}\\b`, 'i'));
    }
  });

  it('keeps one row per student and event, deleted with the student, with a week from 1 to the longest semester (30, #320)', () => {
    const body = tableBody(migration165, 'calendar_imports') ?? '';
    expect(body).toMatch(/user_id\s+text not null references "user" \("id"\) on delete cascade/);
    expect(body).toMatch(/due_week\s+int not null check \(due_week between 1 and 30\)/);
    expect(body).toMatch(/primary key \(user_id, event_uid\)/);
  });

  it('turns Row Level Security on', () => {
    expect(migration165).toMatch(/alter table calendar_imports\s+enable row level security;/);
    expect(schema).toMatch(/alter table calendar_imports\s+enable row level security;/);
  });

  it('schema.sql defines calendar_imports exactly as the migration does', () => {
    expect(tableBody(schema, 'calendar_imports')).not.toBeNull();
    expect(tableBody(schema, 'calendar_imports')).toBe(tableBody(migration165, 'calendar_imports'));
  });

  it('reset.sql drops it before "user", which it points at', () => {
    const drops = [...reset.matchAll(/^drop table if exists [^;]+;/gm)].map((m) => m[0]).join('\n');
    expect(drops.search(/[ ,]calendar_imports[,;]/)).toBeGreaterThan(-1);
    expect(drops.search(/[ ,]calendar_imports[,;]/)).toBeLessThan(drops.search(/[ ,]"user"[,;]/));
  });

  it('the upsert conflict target is its primary key, and it has every column the store uses', () => {
    const body = tableBody(schema, 'calendar_imports') ?? '';
    for (const column of ['user_id', 'event_uid', 'task_id', 'due_week']) {
      expect(body).toMatch(new RegExp(`^${column}\\s`, 'm'));
    }
    expect(store).toMatch(/onConflict: 'user_id,event_uid'/);
  });
});

describe('migration_248_descriptions.sql (#248)', () => {
  const migration248 = read('migration_248_descriptions.sql');

  it('adds tasks.description and creates calendar_enrichments, safe to run twice, in one transaction', () => {
    expect(migration248).toMatch(/alter table tasks add column if not exists description text;/);
    expect(migration248).toMatch(/create table if not exists calendar_enrichments \(/);
    expect(migration248.trim()).toMatch(/^(--.*\n|\s)*begin;[\s\S]*commit;$/);
  });

  it('adds the description column to tasks in schema.sql too', () => {
    expect(tableBody(schema, 'tasks')).toMatch(/^description\s+text,/m);
  });

  it('keeps one row per student and event, deleted with the student', () => {
    const body = tableBody(migration248, 'calendar_enrichments') ?? '';
    expect(body).toMatch(/user_id\s+text not null references "user" \("id"\) on delete cascade/);
    expect(body).toMatch(/primary key \(user_id, event_uid\)/);
  });

  it('turns Row Level Security on', () => {
    expect(migration248).toMatch(/alter table calendar_enrichments\s+enable row level security;/);
    expect(schema).toMatch(/alter table calendar_enrichments\s+enable row level security;/);
  });

  it('schema.sql defines calendar_enrichments exactly as the migration does', () => {
    expect(tableBody(schema, 'calendar_enrichments')).not.toBeNull();
    expect(tableBody(schema, 'calendar_enrichments')).toBe(tableBody(migration248, 'calendar_enrichments'));
  });

  it('reset.sql drops it before "user", which it points at', () => {
    const drops = [...reset.matchAll(/^drop table if exists [^;]+;/gm)].map((m) => m[0]).join('\n');
    expect(drops.search(/[ ,]calendar_enrichments[,;]/)).toBeGreaterThan(-1);
    expect(drops.search(/[ ,]calendar_enrichments[,;]/)).toBeLessThan(drops.search(/[ ,]"user"[,;]/));
  });

  it('the store reads and writes it, upserting on its primary key', () => {
    expect(store).toMatch(/from\('calendar_enrichments'\)/);
  });
});

describe('migration_254_calendar_skips.sql (#254)', () => {
  const migration254 = read('migration_254_calendar_skips.sql');

  it('creates calendar_skips, safe to run twice, in one transaction', () => {
    expect(migration254).toMatch(/create table if not exists calendar_skips \(/);
    expect(migration254.trim()).toMatch(/^(--.*\n|\s)*begin;[\s\S]*commit;$/);
  });

  it('keeps one row per student and event, deleted with the student', () => {
    const body = tableBody(migration254, 'calendar_skips') ?? '';
    expect(body).toMatch(/user_id\s+text not null references "user" \("id"\) on delete cascade/);
    expect(body).toMatch(/event_uid\s+text not null check \(length\(btrim\(event_uid\)\) > 0\)/);
    expect(body).toMatch(/skipped_at\s+timestamptz not null default now\(\)/);
    expect(body).toMatch(/primary key \(user_id, event_uid\)/);
  });

  it('turns Row Level Security on', () => {
    expect(migration254).toMatch(/alter table calendar_skips\s+enable row level security;/);
    expect(schema).toMatch(/alter table calendar_skips\s+enable row level security;/);
  });

  it('schema.sql defines calendar_skips exactly as the migration does', () => {
    expect(tableBody(schema, 'calendar_skips')).not.toBeNull();
    expect(tableBody(schema, 'calendar_skips')).toBe(tableBody(migration254, 'calendar_skips'));
  });

  it('reset.sql drops it before "user", which it points at', () => {
    const drops = [...reset.matchAll(/^drop table if exists [^;]+;/gm)].map((m) => m[0]).join('\n');
    expect(drops.search(/[ ,]calendar_skips[,;]/)).toBeGreaterThan(-1);
    expect(drops.search(/[ ,]calendar_skips[,;]/)).toBeLessThan(drops.search(/[ ,]"user"[,;]/));
  });

  it('the store reads and writes it, upserting on its primary key', () => {
    expect(store).toMatch(/from\('calendar_skips'\)/);
  });
});

describe('migration_remove_unused_tables.sql (the audit)', () => {
  it('runs in one transaction, safe to run twice', () => {
    expect(cleanup.trim()).toMatch(/^(--.*\n|\s)*begin;[\s\S]*commit;$/);
    for (const line of cleanup.split('\n').filter((l) => /^(drop|alter)/.test(l))) {
      expect(line).toMatch(/if exists/);
    }
  });

  it.each(REMOVED_TABLES)('drops %s, which nothing saves or reads', (table) => {
    expect(cleanup).toMatch(new RegExp(`drop table if exists ${table};`));
    expect(tablesIn(schema)).not.toContain(table);
    expect(store).not.toMatch(new RegExp(`from\\('${table}'\\)`));
  });

  it('drops replace_grade_weights, and schema.sql no longer makes it', () => {
    expect(cleanup).toMatch(/drop function if exists replace_grade_weights\(text, jsonb\);/);
    expect(schema).not.toMatch(/replace_grade_weights/);
    expect(store).not.toMatch(/replace_grade_weights/);
  });

  it("drops semester's weekly_capacity, which student_settings replaced", () => {
    expect(cleanup).toMatch(/alter table semester drop column if exists weekly_capacity;/);
    expect(tableBody(schema, 'semester')).not.toMatch(/weekly_capacity/);
    expect(read('seed.sql')).not.toMatch(/insert into semester \([^)]*weekly_capacity/);
  });

  it('touches nothing that holds data', () => {
    for (const table of ['courses', 'tasks', 'reviews', '"user"', 'enrollments', 'student_settings', 'course_checkins', 'week_hours', 'calendar_links', 'calendar_imports']) {
      expect(cleanup).not.toMatch(new RegExp(`(drop table|truncate|delete from|update) (if exists )?${table}\\b`, 'i'));
    }
  });
});

describe('new semester RPC (#305)', () => {
  const migration = read('migration_305_new_semester.sql');
  it('scopes every deletion to the student, clears only their start date, and preserves reusable data', () => {
    const body = migration.split('as $$')[1].split('$$;')[0];
    const deletes = [...body.matchAll(/delete from (\w+) where user_id = p_user_id;/g)].map(m => m[1]);
    expect(deletes.sort()).toEqual(['calendar_imports', 'calendar_enrichments', 'calendar_skips', 'course_checkins', 'week_hours', 'tasks', 'enrollments'].sort());
    expect(body).toContain('update student_settings set semester_start_date = null where user_id = p_user_id;');
    expect(body).not.toMatch(/delete from (courses|reviews|calendar_links|student_settings|"user"|"account"|"session")/);
    expect(body).toContain('pg_advisory_xact_lock(hashtextextended(p_user_id, 116))');
    expect(body).toContain('where id = p_user_id for update;');
    expect(migration).toContain('revoke execute on function start_new_semester(text) from public, anon, authenticated;');
    expect(migration.trim()).toMatch(/^begin;[\s\S]*commit;$/);
    expect(schema).toContain(migration.split('begin;\n\n')[1].split('\ncommit;')[0].trim());
  });
});
