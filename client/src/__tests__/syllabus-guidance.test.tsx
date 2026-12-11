import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import SyllabusScreen from '../app/syllabus';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

function renderScreen() {
  return render(
    <SemesterProvider initial={wallSemester}>
      <SyllabusScreen />
    </SemesterProvider>
  );
}

function pasteAndFind(text: string) {
  fireEvent.changeText(screen.getByTestId('syllabus-input'), text);
  fireEvent.press(screen.getByTestId('syllabus-find'));
}

// Round 1 of usability testing: the screen didn't say what to do, the example
// looked like real content, nothing said what to check, and the unread lines
// buried the results.
describe('Syllabus screen guidance (#238)', () => {
  it('says what to do before anything is chosen', () => {
    renderScreen();
    expect(screen.getByTestId('syllabus-guidance')).toHaveTextContent(
      "Choose your syllabus PDF. We'll find each assignment with its week and hours, and you check them before anything is added."
    );
  });

  it('shows the paste example as a labelled example, not as text in the box', () => {
    renderScreen();
    expect(screen.getByTestId('syllabus-paste-label')).toHaveTextContent('Or paste the syllabus, one assignment per line.');
    expect(screen.getByTestId('syllabus-paste-example')).toHaveTextContent('For example: Week 4: Lab report (3 hours), or Feb 3: Quiz (1 hour)');
    const input = screen.getByTestId('syllabus-input');
    expect(input.props.placeholder).toBeUndefined();
    expect(input.props.value).toBe('');
    expect(input.props.accessibilityHint).toBe('One assignment per line, for example Week 4: Lab report (3 hours)');
  });

  it('says what to check above the results, and that nothing is added yet', () => {
    renderScreen();
    pasteAndFind('Week 4: Lab report (3 hours)');
    expect(screen.getByTestId('syllabus-review-banner')).toHaveTextContent(
      "Check each assignment's week and hours, and remove anything that isn't an assignment." +
        'Nothing is added until you tap Add to semester.'
    );
  });

  it('folds the unread lines into one row the student can open and close', () => {
    renderScreen();
    pasteAndFind(['Week 4: Lab report (3 hours)', 'Office hours are on Tuesdays', 'Bring a laptop'].join('\n'));
    expect(screen.getByText("Couldn't read 2 lines")).toBeTruthy();
    expect(screen.queryByText('Office hours are on Tuesdays')).toBeNull();

    const toggle = screen.getByTestId('syllabus-unread-toggle');
    expect(toggle.props.accessibilityLabel).toBe("Show the 2 lines we couldn't read");
    expect(toggle).toBeCollapsed();
    fireEvent.press(toggle);
    expect(screen.getByTestId('syllabus-unread-toggle')).toBeExpanded();
    expect(screen.getByText('Office hours are on Tuesdays')).toBeTruthy();
    expect(screen.getByText('Bring a laptop')).toBeTruthy();
    expect(screen.getByTestId('syllabus-unread-toggle').props.accessibilityLabel).toBe("Hide the 2 lines we couldn't read");

    fireEvent.press(screen.getByTestId('syllabus-unread-toggle'));
    expect(screen.queryByText('Office hours are on Tuesdays')).toBeNull();
  });

  it('starts folded again for a new reading', () => {
    renderScreen();
    pasteAndFind('Week 4: Lab report (3 hours)\nOffice hours are on Tuesdays');
    fireEvent.press(screen.getByTestId('syllabus-unread-toggle'));
    expect(screen.getByText('Office hours are on Tuesdays')).toBeTruthy();

    pasteAndFind('Week 5: Quiz (1 hour)\nOffice hours are on Tuesdays');
    expect(screen.getByText("Couldn't read 1 line")).toBeTruthy();
    expect(screen.queryByText('Office hours are on Tuesdays')).toBeNull();
  });

  // Review of #238 (card #1316): round 1's P1 typed "Week 2" alone and got nothing.
  it('says what a line needs when nothing is found, and shows the line it could not read', () => {
    renderScreen();
    pasteAndFind('Week 2');
    const banner = screen.getByTestId('syllabus-review-banner');
    expect(banner).toHaveTextContent('No assignments found. Each one needs a week or a date, for example: Week 4: Lab report (3 hours) or Feb 3: Quiz (1 hour). Dates work once your semester start date is set in Settings.');
    expect(banner).not.toHaveTextContent(/Add to semester/);
    expect(screen.queryByTestId('syllabus-add')).toBeNull();
    expect(screen.getByText('Week 2')).toBeTruthy();
    expect(screen.getByTestId('syllabus-unread-toggle')).toBeExpanded();
  });

  // Usability test 2: a date typed in place of a week found nothing.
  it('places a dated line in its week from the start date', () => {
    render(
      <SemesterProvider initial={{ ...wallSemester, semesterStartDate: '2027-01-20' }}>
        <SyllabusScreen />
      </SemesterProvider>
    );
    pasteAndFind('January 28: Homework due (2.5 hours)');
    expect(screen.getByDisplayValue('Homework due')).toBeTruthy();
    expect(screen.getByDisplayValue('2')).toBeTruthy();
    expect(screen.getByDisplayValue('2.5')).toBeTruthy();
  });

  it('does not mention Settings once a start date is set', () => {
    render(
      <SemesterProvider initial={{ ...wallSemester, semesterStartDate: '2027-01-20' }}>
        <SyllabusScreen />
      </SemesterProvider>
    );
    pasteAndFind('Week 2');
    expect(screen.getByTestId('syllabus-review-banner')).toHaveTextContent(
      'No assignments found. Each one needs a week or a date, for example: Week 4: Lab report (3 hours) or Feb 3: Quiz (1 hour).'
    );
    expect(screen.getByTestId('syllabus-review-banner')).not.toHaveTextContent(/Settings/);
  });

  it('keeps the checking banner after the student removes every item', () => {
    renderScreen();
    pasteAndFind('Week 4: Lab report (3 hours)');
    fireEvent.press(screen.getByLabelText('Remove Lab report'));
    expect(screen.getByTestId('syllabus-review-banner')).toHaveTextContent(
      /Check each assignment's week and hours/
    );
  });

  it('keeps the unread lines below Add to semester', () => {
    renderScreen();
    pasteAndFind('Week 4: Lab report (3 hours)\nOffice hours are on Tuesdays');
    // The rendered tree lists elements in screen order.
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('"syllabus-add"')).toBeGreaterThan(-1);
    expect(tree.indexOf('"syllabus-unread"')).toBeGreaterThan(tree.indexOf('"syllabus-add"'));
  });
});
