import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

interface DialogMeta {
  id: string;
  level: string;
  scenario: string;
  scenarioEmoji: string;
  turns: { speaker: string }[];
}

const dialogFiles = import.meta.glob('/../../data/dialogs/*.json', { eager: true }) as Record<string, { default?: DialogMeta } & DialogMeta>;

function loadDialogs(): DialogMeta[] {
  return Object.values(dialogFiles).map(m => ('default' in m && m.default) ? m.default : m as DialogMeta);
}

export default function ConversationsPage() {
  const navigate = useNavigate();
  const [dialogs, setDialogs] = useState<DialogMeta[]>([]);

  useEffect(() => {
    setDialogs(loadDialogs());
  }, []);

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Conversations</h2>
        <p className="text-gray-600 dark:text-gray-400 mt-1">
          Practice real-life dialogues. Listen to the NPC, then speak your response.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {dialogs.map(dialog => {
          const userTurns = dialog.turns.filter(t => t.speaker === 'user').length;
          return (
            <button
              key={dialog.id}
              onClick={() => navigate(`/conversations/${dialog.id}`)}
              className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border border-gray-200 dark:border-gray-700 hover:border-indigo-400 hover:shadow-md transition-all text-left"
            >
              <div className="text-4xl mb-3">{dialog.scenarioEmoji}</div>
              <h3 className="font-semibold text-gray-900 dark:text-white text-lg">{dialog.scenario}</h3>
              <div className="flex items-center gap-2 mt-2">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                  {dialog.level}
                </span>
                <span className="text-sm text-gray-500 dark:text-gray-400">{userTurns} speaking turns</span>
              </div>
            </button>
          );
        })}
      </div>

      {dialogs.length === 0 && (
        <p className="text-center text-gray-500 dark:text-gray-400 mt-8">No dialog scenarios found.</p>
      )}
    </div>
  );
}
