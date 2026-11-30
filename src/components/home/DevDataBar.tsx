import { Button } from '../shared/Button';
import { useAppData } from '../../context/AppDataContext';
import { buildDemoData } from '../../lib/demoData';
import { DevToolsLauncher } from './DevToolsLauncher';

/**
 * Dev-only seeding controls, for checking the responsive layout and PDF
 * pagination without hand-entering thirty items. The tools sit in the
 * floating dev panel, and each one closes it. Never rendered in a
 * production build — `import.meta.env.DEV` is statically false there, so the
 * whole component (and `demoData`) is dropped by the bundler.
 */
export function DevDataBar() {
  const { replaceData, resetAll } = useAppData();

  return (
    <DevToolsLauncher>
      {(close) => (
        <>
          <Button
            size="sm"
            block
            onClick={() => {
              replaceData(buildDemoData(12, 30));
              close();
            }}
          >
            Load Demo Data (12 members)
          </Button>
          <Button
            size="sm"
            block
            onClick={() => {
              replaceData(buildDemoData(4, 12));
              close();
            }}
          >
            Load Small Set (4 members)
          </Button>
          <Button
            size="sm"
            block
            variant="danger"
            onClick={() => {
              resetAll();
              close();
            }}
          >
            Reset
          </Button>
        </>
      )}
    </DevToolsLauncher>
  );
}
