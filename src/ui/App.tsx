import { useEffect, useRef, useState } from 'react';
import { AppShell } from './AppShell';
import { ErrorBoundary } from './ErrorBoundary';
import { NoticeContext, type Notice } from './hooks/notice';
import { useRoute, type Route } from './router';
import { CaptureScreen } from './screens/CaptureScreen';
import { CurveScreen } from './screens/CurveScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { ReviewScreen } from './screens/ReviewScreen';
import { TodayScreen } from './screens/TodayScreen';

const SCREENS: Record<Route, () => React.JSX.Element> = {
  today: TodayScreen,
  review: ReviewScreen,
  library: LibraryScreen,
  curve: CurveScreen,
  capture: CaptureScreen,
};

export function App() {
  const route = useRoute();
  const [notice, setNotice] = useState<Notice | null>(null);
  const firstRender = useRef(true);

  // On navigation, start at the top and move focus to the new screen's heading.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>('main h1')?.focus();
  }, [route]);

  const Screen = SCREENS[route];
  return (
    <NoticeContext value={setNotice}>
      <AppShell route={route} notice={notice?.route === route ? notice.text : null}>
        <ErrorBoundary resetKey={route}>
          <Screen />
        </ErrorBoundary>
      </AppShell>
    </NoticeContext>
  );
}
