import React from 'react';
import { Text } from 'react-native';
import { render, screen, within } from '@testing-library/react-native';
import { ScreenHeader } from '../components/ScreenHeader';

/**
 * End-to-end pass, 8 Dec 2026: at 375 points wide, with "Week 15 of 15" and
 * Forecast's load pill, help and log-out buttons, the title had to share a
 * row with those buttons and broke as "Forecas" / "t". The title now has its
 * own line, and the week chip and the buttons share the line under it, where
 * they can wrap instead of squeezing the title.
 */
describe('ScreenHeader', () => {
  const header = (props: Partial<React.ComponentProps<typeof ScreenHeader>> = {}) =>
    render(
      <ScreenHeader
        eyebrow="Fall 2026"
        title="Forecast"
        week={15}
        right={<Text testID="right-item">Light week</Text>}
        {...props}
      />
    );

  it('gives the title its own line, apart from the buttons beside it', () => {
    header();
    const meta = screen.getByTestId('screen-header-meta');
    expect(within(meta).queryByRole('header')).toBeNull();
    expect(screen.getByRole('header')).toHaveTextContent('Forecast');
  });

  it('puts the week chip and the right-hand items on the line under the title, wrapping when tight', () => {
    header();
    const meta = screen.getByTestId('screen-header-meta');
    expect(within(meta).getByTestId('week-chip')).toHaveTextContent(/Week 15 of 15/);
    expect(within(meta).getByTestId('right-item')).toBeTruthy();
    expect(meta).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap' });
  });

  it('leaves out the line under the title when there is no week and nothing beside it', () => {
    header({ week: undefined, right: undefined });
    expect(screen.queryByTestId('screen-header-meta')).toBeNull();
    expect(screen.getByRole('header')).toHaveTextContent('Forecast');
  });

  it('still shows the right-hand items without a week, as on the empty Forecast', () => {
    header({ week: undefined });
    expect(within(screen.getByTestId('screen-header-meta')).getByTestId('right-item')).toBeTruthy();
    expect(screen.queryByTestId('week-chip')).toBeNull();
  });
});
