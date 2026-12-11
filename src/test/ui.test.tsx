import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { LeftToolRail } from '../components/LeftToolRail';
import { RightModeTabs } from '../components/RightModeTabs';
import { SubjectAnalysisDock } from '../components/SubjectAnalysisDock';
import { SystemBar } from '../components/SystemBar';
import { useWinterStore } from '../store/useWinterStore';

describe('WINTER-01 UI Controls Integration', () => {
  beforeEach(() => {
    useWinterStore.getState().resetSimulation();
    useWinterStore.getState().setRenderMode('xray');
  });

  it('launches with exterior as default render mode, REGISTRY monitor open, and switches render modes & tactical glove from RightModeTabs', () => {
    expect(useWinterStore.getState().config.defaultRenderMode).toBe('exterior');
    expect(useWinterStore.getState().bottomMonitorOpen).toBe(true);
    expect(useWinterStore.getState().bottomTab).toBe('registry');
    expect(useWinterStore.getState().tacticalGloveVisible).toBe(true);
    render(<RightModeTabs />);
    fireEvent.click(screen.getByText('EXTERIOR'));
    expect(useWinterStore.getState().renderMode).toBe('exterior');

    fireEvent.click(screen.getByText('WIREFRAME'));
    expect(useWinterStore.getState().renderMode).toBe('wireframe');

    fireEvent.click(screen.getByText('TACTICAL GLOVE'));
    expect(useWinterStore.getState().tacticalGloveVisible).toBe(false);
    fireEvent.click(screen.getByText('TACTICAL GLOVE'));
    expect(useWinterStore.getState().tacticalGloveVisible).toBe(true);
  });

  it('engages E-STOP from LeftToolRail and updates SystemBar SRC cell', () => {
    render(
      <>
        <SystemBar />
        <LeftToolRail />
      </>,
    );

    expect(screen.getByText(/NOMINAL/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('E-STOP'));
    expect(useWinterStore.getState().arm.eStopActive).toBe(true);
    expect(screen.getByText(/E-STOP HALT/i)).toBeInTheDocument();
  });

  it('renders Winter Soldier dossier photo, full name, and codename in SubjectAnalysisDock', () => {
    render(<SubjectAnalysisDock />);
    expect(screen.getByText('James Buchanan "Bucky" Barnes')).toBeInTheDocument();
    expect(screen.getByText('Winter Soldier')).toBeInTheDocument();
    const img = screen.getByAltText('James Buchanan "Bucky" Barnes — Winter Soldier');
    expect(img).toHaveAttribute(
      'src',
      '/assets/aistudio/ba4bad17451852664d57762f7267d2a55d-05-bucky-4-winter-soldier.2x.w710_5b632185.webp',
    );
  });
});
