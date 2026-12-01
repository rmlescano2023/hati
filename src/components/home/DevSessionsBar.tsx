import { useId, useState } from 'react';
import { Button } from '../shared/Button';
import { isJoined } from '../../lib/collection';
import { useSessionsStore } from '../../context/SessionsStoreContext';
import { buildDemoSessions, buildNeedsSetupSessions } from '../../lib/demoSessions';
import type { Guide } from '../../lib/guideOffer';
import { whatsNewPreviewChoices } from '../../lib/whatsNew';
import { DevToolsLauncher } from './DevToolsLauncher';
import styles from './DevToolsLauncher.module.css';

type Props = {
  /** Runs the onboarding tour regardless of whether this account has seen it. */
  onPreviewTour?: () => void;
  /**
   * Opens "What's new" as an account that last saw `seen` would get it, without writing the seen marker,
   * so it can be previewed again.
   */
  onPreviewWhatsNew?: (seen: number) => void;
  /** Opens a guide's once-only offer without writing its seen flag, so it can be previewed again. */
  onPreviewOffer?: (guide: Guide) => void;
  /** Opens Collection with the "Already settled?" question, even if it was answered. */
  onAskAlreadySettled?: () => void;
};

/**
 * Dev-only seeding for the launcher and History: a spread of drafts and closed
 * sessions, so both lists can be eyeballed without creating a dozen by hand,
 * and a few unplaced ones for Collection's Needs setup question.
 *
 * The two "add" seeds only ever append, so they are safe on the shared
 * database. "Seed Sessions (replace)" and "Clear All" delete every session the
 * signed-in account owns, real ones included, with their payments, so never use
 * them on an account that holds real data. Sessions it joined belong to their
 * organizers, so these leave them alone.
 *
 * The tools sit in the floating dev panel, and each one closes it.
 *
 * Never rendered in a production build — `import.meta.env.DEV` is statically
 * false there, so this component and `demoSessions` are dropped by the bundler.
 */
export function DevSessionsBar({
  onPreviewTour,
  onPreviewWhatsNew,
  onPreviewOffer,
  onAskAlreadySettled,
}: Props) {
  const { sessions, replaceAllSessions, appendSessions } = useSessionsStore();

  return (
    <DevToolsLauncher>
      {(close) => (
        <>
          <Button
            size="sm"
            block
            onClick={() => {
              replaceAllSessions(buildDemoSessions());
              close();
            }}
          >
            Seed Sessions (replace)
          </Button>
          <Button
            size="sm"
            block
            onClick={() => {
              appendSessions(buildDemoSessions());
              close();
            }}
          >
            Seed Sessions (add)
          </Button>
          <Button
            size="sm"
            block
            onClick={() => {
              appendSessions(buildNeedsSetupSessions());
              close();
            }}
          >
            Seed Needs setup (add)
          </Button>
          {onPreviewTour && (
            <Button
              size="sm"
              block
              onClick={() => {
                onPreviewTour();
                close();
              }}
            >
              Preview Tour
            </Button>
          )}
          {onPreviewWhatsNew && (
            <PreviewWhatsNew
              onChoose={(seen) => {
                onPreviewWhatsNew(seen);
                close();
              }}
            />
          )}
          {onPreviewOffer && (
            <>
              <Button
                size="sm"
                block
                onClick={() => {
                  onPreviewOffer('expenses');
                  close();
                }}
              >
                Preview Expenses offer
              </Button>
              <Button
                size="sm"
                block
                onClick={() => {
                  onPreviewOffer('collection');
                  close();
                }}
              >
                Preview Collection offer
              </Button>
            </>
          )}
          {onAskAlreadySettled && (
            <Button
              size="sm"
              block
              onClick={() => {
                onAskAlreadySettled();
                close();
              }}
            >
              Ask Already settled
            </Button>
          )}
          <Button
            size="sm"
            block
            variant="danger"
            disabled={sessions.every(isJoined)}
            onClick={() => {
              if (
                window.confirm('Delete every session, including History? This cannot be undone.')
              ) {
                replaceAllSessions([]);
              }
              close();
            }}
          >
            Clear All
          </Button>
        </>
      )}
    </DevToolsLauncher>
  );
}

/**
 * "Preview What's new" expands to one choice per account to preview as. Toggling it keeps the panel open;
 * choosing one runs the preview and closes it. The launcher mounts this only while the panel is open, so
 * the list starts collapsed every time.
 */
function PreviewWhatsNew({ onChoose }: { onChoose: (seen: number) => void }) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();

  return (
    <>
      <Button
        size="sm"
        block
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={() => setExpanded((e) => !e)}
      >
        Preview What&apos;s new
      </Button>
      <div id={listId} className={styles.choices} hidden={!expanded}>
        {whatsNewPreviewChoices().map(({ seen, label }) => (
          <Button key={seen} size="sm" block onClick={() => onChoose(seen)}>
            {label}
          </Button>
        ))}
      </div>
    </>
  );
}
