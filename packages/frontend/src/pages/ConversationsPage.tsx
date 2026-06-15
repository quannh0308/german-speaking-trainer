import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PRACTICE_MODES, MODE_META } from '../utils/conversation-practice';

interface DialogMeta {
  id: string;
  level: string;
  scenario: string;
  scenarioEmoji: string;
  turns: { speaker: string }[];
}

const dialogFiles = import.meta.glob('/data/dialogs/*.json', { eager: true }) as Record<string, { default?: DialogMeta } & DialogMeta>;

function loadDialogs(): DialogMeta[] {
  return Object.values(dialogFiles).map(m => ('default' in m && m.default) ? m.default : m as DialogMeta);
}

export default function ConversationsPage() {
  const navigate = useNavigate();
  const [dialogs, setDialogs] = useState<DialogMeta[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    setDialogs(loadDialogs());
  }, []);

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Conversations</h2>
        <p className="text-gray-600 dark:text-gray-400 mt-1">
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
              className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700 hover:border-indigo-400 hover:shadow-md transition-all"
            >
              <div className="text-4xl mb-3">{dialog.scenarioEmoji}</div>
              <h3 className="font-semibold text-gray-900 dark:text-white text-lg">{dialog.scenario}</h3>
              <div className="flex items-center gap-2 mt-2 mb-4">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                  {dialog.level}
                </span>
                <span className="text-sm text-gray-500 dark:text-gray-400">{userTurns} turns</span>
              </div>

              {!isOpen ? (
                <button
                  onClick={() => setOpenId(dialog.id)}
                  className="w-full px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors"
                >
                  Practice →
                </button>
              ) : (
                <div className="space-y-2">
                  {PRACTICE_MODES.map(m => (
                    <button
                      key={m}
                      onClick={() => navigate(`/conversations/${dialog.id}/practice?mode=${m}`)}
                      className="w-full text-left px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors"
                    >
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {MODE_META[m].emoji} {MODE_META[m].label}
                      </span>
                      <span className="block text-xs text-gray-500 dark:text-gray-400">{MODE_META[m].blurb}</span>
                    </button>
                  ))}
                  <button
                    onClick={() => navigate(`/conversations/${dialog.id}`)}
                    className="w-full text-left px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors"
                  >
                    <span className="text-sm font-medium text-gray-900 dark:text-white">🎤 Speak it</span>
                    <span className="block text-xs text-gray-500 dark:text-gray-400">Record your reply, scored for pronunciation</span>
                  </button>
                  <button
                    onClick={() => setOpenId(null)}
                    className="w-full px-3 py-1.5 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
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
        <p className="text-center text-gray-500 dark:text-gray-400 mt-8">No dialog scenarios found.</p>
      )}
    </div>
  );
}
