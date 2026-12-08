import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Dialog } from '@german-trainer/shared';
import { PRACTICE_MODES, MODE_META } from '../utils/conversation-practice';

const dialogFiles = import.meta.glob('/data/dialogs/*.json', { eager: true }) as Record<string, { default?: Dialog } & Dialog>;

function loadDialogs(): Dialog[] {
  return Object.values(dialogFiles).map(m => ('default' in m && m.default) ? m.default : m as Dialog);
}

export default function ConversationsPage() {
  const navigate = useNavigate();
  const [dialogs, setDialogs] = useState<Dialog[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    setDialogs(loadDialogs());
  }, []);

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-fg ">Conversations</h2>
        <p className="text-fg-muted  mt-1">
          Practice real-life dialogues — <span className="font-medium">speak</span> your reply, or practice
          silently with <span className="font-medium">no microphone</span> 🔇.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {dialogs.map(dialog => {
          const userTurns = dialog.turns.filter(t => t.speaker === 'user').length;
          const isOpen = openId === dialog.id;
          return (
            <div
              key={dialog.id}
              className="bg-surface  rounded-xl p-6 shadow-sm border border-border  hover:border-accent hover:shadow-md transition-all"
            >
              <div className="text-4xl mb-3">{dialog.scenarioEmoji}</div>
              <h3 className="font-semibold text-fg  text-lg">{dialog.scenario}</h3>
              <div className="flex items-center gap-2 mt-2 mb-4">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-success-soft text-success-strong  ">
                  {dialog.level}
                </span>
                <span className="text-sm text-fg-subtle ">{userTurns} turns</span>
              </div>

              {!isOpen ? (
                <button
                  onClick={() => setOpenId(dialog.id)}
                  className="w-full px-3 py-2 rounded-lg bg-accent text-accent-fg text-sm font-medium hover:bg-accent-strong transition-colors"
                >
                  Practice →
                </button>
              ) : (
                <div className="space-y-2">
                  {PRACTICE_MODES.map(m => (
                    <button
                      key={m}
                      onClick={() => navigate(`/conversations/${dialog.id}/practice?mode=${m}`)}
                      className="w-full text-left px-3 py-2 rounded-lg border border-border  hover:border-accent hover:bg-accent-soft  transition-colors"
                    >
                      <span className="text-sm font-medium text-fg ">
                        {MODE_META[m].emoji} {MODE_META[m].label}
                      </span>
                      <span className="block text-xs text-fg-subtle ">{MODE_META[m].blurb}</span>
                    </button>
                  ))}
                  <button
                    onClick={() => navigate(`/conversations/${dialog.id}`)}
                    className="w-full text-left px-3 py-2 rounded-lg border border-border  hover:border-accent hover:bg-accent-soft  transition-colors"
                  >
                    <span className="text-sm font-medium text-fg ">🎤 Speak it</span>
                    <span className="block text-xs text-fg-subtle ">Record your reply, scored for pronunciation</span>
                  </button>
                  <button
                    onClick={() => setOpenId(null)}
                    className="w-full px-3 py-1.5 text-xs text-fg-subtle hover:text-fg-muted "
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {dialogs.length === 0 && (
        <p className="text-center text-fg-subtle  mt-8">No dialog scenarios found.</p>
      )}
    </div>
  );
}
