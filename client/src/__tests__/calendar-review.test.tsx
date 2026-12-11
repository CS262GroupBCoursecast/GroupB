import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import CalendarScreen from '../app/calendar';
import WeekScreen from '../app/(tabs)/week';
import { CalendarLinkCard } from '../components/CalendarLinkCard';
import { addCalendarEvents, CalendarProposals, fetchCalendarEvents, fetchCalendarLinkStatus } from '../lib/api';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * US-49 (#165): review the events from a Moodle calendar before they are
 * added, like the syllabus review (US-30). wallSemester has CS 262 (c1) and
 * MATH 251 (c2), and the current week is 3.
 */

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('../lib/api', () => ({
  // US-50: the screen also asks for changes; none in these tests.
  fetchCalendarChanges: jest.fn(async () => ({ changes: [], newEvents: 0 })),
  settleCalendarChanges: jest.fn(),
  fetchCalendarEvents: jest.fn(),
  addCalendarEvents: jest.fn(),
  fetchCalendarLinkStatus: jest.fn(),
  saveCalendarLink: jest.fn(),
  addReview: jest.fn(),
}));
const mockFetch = jest.mocked(fetchCalendarEvents);
const mockAdd = jest.mocked(addCalendarEvents);
const mockStatus = jest.mocked(fetchCalendarLinkStatus);

jest.setTimeout(30000);

const loaded: CalendarProposals = {
  proposals: [
    { eventId: 'e1', title: 'Lab 9', dueWeek: 3, courseId: 'c1', moodleCourse: 'CS262-A FA26', alreadyInSemester: false },
    { eventId: 'e2', title: 'Club social', dueWeek: 4, courseId: null, moodleCourse: null, alreadyInSemester: false },
    { eventId: 'e3', title: 'Midterm', dueWeek: 6, courseId: 'c2', moodleCourse: 'MATH251-B FA26', alreadyInSemester: true },
  ],
  alreadyAdded: 2,
  outsideSemester: 1,
};

beforeEach(() => {
  mockPush.mockClear();
  mockFetch.mockReset();
  mockAdd.mockReset();
  mockStatus.mockReset();
});

/** The review screen with This week beside it, so a test can see the tasks arrive. */
async function renderReview(result: CalendarProposals = loaded) {
  mockFetch.mockResolvedValue(result);
  render(
    <SemesterProvider initial={wallSemester}>
      <CalendarScreen />
      <WeekScreen />
    </SemesterProvider>
  );
  await act(async () => {});
}

const pressAdd = async () => {
  fireEvent.press(screen.getByTestId('calendar-add'));
  await act(async () => {});
};

/** #318: helpers for the two steps. */
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const place = (name: string, code: string, named = true) => {
  press(`${named ? 'Use another course' : 'Choose a course'} for ${name}`);
  press(`Put ${name} in ${code}`);
};
const next = () => fireEvent.press(screen.getByTestId('calendar-next'));
const oneByOne = () => press('Review one by one');
const status = (name: string) => within(screen.getAllByTestId('course-choice')
  .find((card) => within(card).queryByRole('header', { name }) !== null)!).getByTestId('course-choice-status');

describe('what the review shows', () => {
  it('says it is reading the calendar until the events arrive', () => {
    mockFetch.mockReturnValue(new Promise(() => {}));
    render(
      <SemesterProvider initial={wallSemester}>
        <CalendarScreen />
      </SemesterProvider>
    );
    expect(screen.getByText('Reading your Moodle calendar…')).toBeTruthy();
  });

  it('asks about the courses first, then shows each event with its title and week (#318)', async () => {
    await renderReview();
    expect(screen.getByTestId('import-step')).toHaveTextContent('Step 1 of 2 · Courses');
    expect(screen.getByText(/Moodle found 3 new assignments in 2 courses/)).toBeTruthy();
    expect(screen.queryByTestId('draft-title-0')).toBeNull();
    next();
    oneByOne();
    expect(screen.getByTestId('draft-title-0').props.value).toBe('Lab 9');
    expect(screen.getByTestId('draft-week-0').props.value).toBe('3');
    expect(screen.getByTestId('draft-hours-0').props.value).toBe('');
  });

  it('shows the matched course chosen, and an event with no course in Moodle skipped', async () => {
    await renderReview();
    expect(screen.getByRole('button', { name: 'Use CS 262 for CS262-A FA26' })).toBeSelected();
    expect(status('No course in Moodle')).toHaveTextContent(/Skipped$/);
    press('Choose a course for Club social');
    expect(screen.getByRole('button', { name: 'Put Club social in CS 262' })).not.toBeSelected();
  });

  // TJ's bug list: exporting every course at once gave no sign of which Moodle
  // course each event came from. Each Moodle course now has its own card.
  it('names each Moodle course on its own card, and an event with no course says so', async () => {
    await renderReview();
    expect(screen.getByRole('header', { name: 'CS262-A FA26' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'MATH251-B FA26' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'No course in Moodle' })).toBeTruthy();
    expect(screen.getByText('1 event: Club social')).toBeTruthy();
  });

  it('only goes on once an event taken off skip has a course', async () => {
    await renderReview();
    press('Undo skip Club social');
    expect(status('No course in Moodle')).toHaveTextContent(/Choose$/);
    expect(screen.getByTestId('calendar-next')).toBeDisabled();
    place('Club social', 'MATH 251', false);
    expect(screen.getByTestId('calendar-next')).toBeEnabled();
  });

  it('asks what to do about an event the syllabus already added', async () => {
    await renderReview();
    next();
    press('MATH 251, 1 assignment, 1 to check');
    expect(screen.getByTestId('draft-duplicate-hint-2')).toHaveTextContent(
      'Already in your semester: Midterm, week 6 in MATH 251. Remove this one, or keep both if it is a different assignment.'
    );
    expect(screen.getByTestId('calendar-add')).toBeDisabled();
  });

  it('says what it left out, and why', async () => {
    await renderReview();
    expect(screen.getByTestId('calendar-skipped')).toHaveTextContent(
      'Not shown: 2 events were added before, and 1 event falls outside weeks 1 to 15.'
    );
  });

  it('says when there is nothing new', async () => {
    await renderReview({ proposals: [], alreadyAdded: 4, outsideSemester: 0 });
    expect(screen.getByTestId('calendar-nothing-new')).toHaveTextContent('Nothing new in your Moodle calendar.');
    expect(screen.queryByTestId('calendar-add')).toBeNull();
  });

  it("shows the server's message in plain words when the calendar cannot be read", async () => {
    mockFetch.mockRejectedValue(new Error('Moodle did not accept that link. Copy a new calendar link from Moodle.'));
    render(
      <SemesterProvider initial={wallSemester}>
        <CalendarScreen />
      </SemesterProvider>
    );
    expect(await screen.findByTestId('calendar-load-error')).toHaveTextContent(
      'Moodle did not accept that link. Copy a new calendar link from Moodle.'
    );
  });
});

describe('adding', () => {
  it('keeps Next off until every course has a choice, and says how many are left', async () => {
    await renderReview();
    press('Undo skip Club social');
    expect(screen.getByTestId('calendar-undecided')).toHaveTextContent('1 course still needs a choice');
    expect(screen.queryByTestId('calendar-add')).toBeNull();
  });

  it('sends the kept events with their event ids, courses, weeks and any hours typed', async () => {
    mockAdd.mockResolvedValue([]);
    await renderReview();
    press('Undo skip Club social');
    place('Club social', 'MATH 251', false);
    next();
    press('MATH 251, 2 assignments, 1 to check');
    press('Keep both: Midterm');
    oneByOne();
    fireEvent.changeText(screen.getByTestId('draft-hours-0'), '2');
    fireEvent.changeText(screen.getByTestId('draft-week-1'), '5');
    await pressAdd();

    expect(mockAdd).toHaveBeenCalledWith(
      [
        { eventId: 'e1', courseId: 'c1', title: 'Lab 9', dueWeek: 3, estimatedHours: 2 },
        { eventId: 'e2', courseId: 'c2', title: 'Club social', dueWeek: 5, estimatedHours: null },
        { eventId: 'e3', courseId: 'c2', title: 'Midterm', dueWeek: 6, estimatedHours: null },
      ],
      [],
      []
    );
  });

  it('leaves out an event the student removed, and sends it as skipped so it is not offered again (#254)', async () => {
    mockAdd.mockResolvedValue([]);
    await renderReview();
    press('Undo skip Club social');
    place('Club social', 'MATH 251', false);
    next();
    oneByOne();
    fireEvent.press(screen.getAllByRole('button', { name: 'Remove Club social' })[0]);
    fireEvent.press(screen.getAllByRole('button', { name: 'Remove Midterm' })[0]);
    await pressAdd();
    expect(mockAdd).toHaveBeenCalledWith([expect.objectContaining({ eventId: 'e1' })], [], ['e2', 'e3']);
    expect(screen.getByTestId('calendar-status')).toHaveTextContent(/Skipped 2 events\. They will not be offered again\./);
  });

  it('only leaves a skipped Moodle course out of this import, without sending it as skipped', async () => {
    mockAdd.mockResolvedValue([]);
    await renderReview();
    next();
    press('MATH 251, 1 assignment, 1 to check');
    press('Keep both: Midterm');
    await pressAdd();
    expect(mockAdd).toHaveBeenCalledWith([expect.objectContaining({ eventId: 'e1' }), expect.objectContaining({ eventId: 'e3' })], [], []);
  });

  it('still saves the skips when the student removed every event (#254)', async () => {
    mockAdd.mockResolvedValue([]);
    await renderReview({ ...loaded, proposals: [loaded.proposals[1]] });
    press('Undo skip Club social');
    place('Club social', 'CS 262', false);
    next();
    oneByOne();
    fireEvent.press(screen.getByRole('button', { name: 'Remove Club social' }));
    expect(screen.getByTestId('calendar-add')).toHaveTextContent('Skip 1 event');
    await pressAdd();
    expect(mockAdd).toHaveBeenCalledWith([], [], ['e2']);
    expect(screen.getByTestId('calendar-status')).toHaveTextContent('Skipped 1 event. It will not be offered again.');
    expect(screen.queryByTestId('calendar-add')).toBeNull();
  });

  it('puts the added tasks in the semester and says how many', async () => {
    mockAdd.mockResolvedValue([
      { id: 'c1-syl-1', courseId: 'c1', title: 'Lab 9', dueWeek: 3, estimatedHours: null, done: false },
    ]);
    await renderReview({ ...loaded, proposals: [loaded.proposals[0]] });
    next();
    expect(screen.getByTestId('calendar-add')).toHaveTextContent('Add 1 assignment');
    await pressAdd();

    expect(screen.getByTestId('calendar-status')).toHaveTextContent('Added 1 assignment from your Moodle calendar.');
    expect(screen.getByTestId('row-c1-syl-1')).toBeTruthy(); // on This week, due week 3
    expect(screen.queryByTestId('calendar-add')).toBeNull();
  });

  it('refuses a bad week before sending, like the syllabus review, and says which', async () => {
    await renderReview({ ...loaded, proposals: [loaded.proposals[0]] });
    next();
    oneByOne();
    fireEvent.changeText(screen.getByTestId('draft-week-0'), '16');
    await pressAdd();
    expect(mockAdd).not.toHaveBeenCalled();
    expect(screen.getByTestId('calendar-status')).toHaveTextContent('Fix the highlighted assignments first.');
    press('Back to the short list'); // the course is open, with the problem on its row
    expect(screen.getByTestId('import-row-error-0')).toBeTruthy();
  });

  it("keeps the list, and shows the server's message, when adding fails", async () => {
    mockAdd.mockRejectedValue(new Error('Task 1: that calendar event was already added'));
    await renderReview({ ...loaded, proposals: [loaded.proposals[0]] });
    next();
    await pressAdd();
    expect(screen.getByTestId('calendar-status')).toHaveTextContent('Task 1: that calendar event was already added');
    expect(screen.getByRole('button', { name: 'CS 262, 1 assignment' })).toBeTruthy();
  });
});

// #248 option c: an event that describes an assignment already in the semester
// is offered as a description to add, not a duplicate task.
describe('events skipped before (#254)', () => {
  const withSkipped: CalendarProposals = {
    ...loaded,
    proposals: [],
    skipped: [{ eventId: 'e2', title: 'Club social', dueWeek: 4, courseId: null, moodleCourse: null, alreadyInSemester: false }],
  };

  it('are not listed, but can be shown again', async () => {
    await renderReview(withSkipped);
    expect(screen.queryByTestId('course-choice')).toBeNull();
    expect(screen.getByTestId('calendar-nothing-new')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Show 1 skipped event' }));
    expect(screen.getByText('1 event: Club social')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show 1 skipped event' })).toBeNull();
  });

  it('can be added once shown', async () => {
    mockAdd.mockResolvedValue([]);
    await renderReview(withSkipped);
    fireEvent.press(screen.getByRole('button', { name: 'Show 1 skipped event' }));
    press('Undo skip Club social');
    place('Club social', 'CS 262', false);
    next();
    await pressAdd();
    expect(mockAdd).toHaveBeenCalledWith([expect.objectContaining({ eventId: 'e2', courseId: 'c1' })], [], []);
  });

  it('offers nothing to show when none were skipped', async () => {
    await renderReview();
    expect(screen.queryByRole('button', { name: /skipped event/ })).toBeNull();
  });
});

describe('adding a description to an assignment you already have (#248)', () => {
  const withEnrichment: CalendarProposals = {
    proposals: [],
    enrichments: [{ eventId: 'd1', taskId: 'proj', description: 'Build the semester-long software project.', title: 'Big project' }],
    alreadyAdded: 0,
    outsideSemester: 0,
  };

  it('shows the description with an Add description action', async () => {
    await renderReview(withEnrichment);
    expect(screen.getByTestId('calendar-enrich-0')).toBeTruthy();
    expect(screen.getByText('Build the semester-long software project.')).toBeTruthy();
  });

  it('posts the enrichment and updates the task, without adding a duplicate', async () => {
    mockAdd.mockResolvedValue([]);
    await renderReview(withEnrichment);
    fireEvent.press(screen.getByTestId('calendar-enrich-add-0'));
    await act(async () => {});
    expect(mockAdd).toHaveBeenCalledWith([], [{ eventId: 'd1', taskId: 'proj' }]);
    expect(screen.getByTestId('calendar-status')).toHaveTextContent('Added a description to 1 assignment.');
    expect(screen.queryByTestId('calendar-enrich-0')).toBeNull();
  });
});

describe('the way in, from the Courses card', () => {
  it('offers Review calendar events once a link is saved', async () => {
    mockStatus.mockResolvedValue({ saved: true, savedAt: '2026-11-16T20:00:00.000Z' });
    render(<CalendarLinkCard />);
    fireEvent.press(await screen.findByRole('button', { name: 'Review the events in your Moodle calendar' }));
    expect(mockPush).toHaveBeenCalledWith('/calendar');
  });

  it('does not offer it before a link is saved', async () => {
    mockStatus.mockResolvedValue({ saved: false, savedAt: null });
    render(<CalendarLinkCard />);
    await screen.findByTestId('calendar-link-input');
    expect(screen.queryByTestId('calendar-review')).toBeNull();
  });
});
