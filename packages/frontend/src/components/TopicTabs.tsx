interface TopicTab {
  label: string;
  value: string | null;
}

const TOPICS: TopicTab[] = [
  { label: 'All', value: null },
  { label: 'Political/Economic', value: 'political' },
  { label: 'Science', value: 'science' },
  { label: 'Daily Life', value: 'daily' },
];

interface TopicTabsProps {
  selectedTopic: string | null;
  onTopicChange: (topic: string | null) => void;
}

function TopicTabs({ selectedTopic, onTopicChange }: TopicTabsProps) {
  return (
    <div className="flex gap-1 border-b border-gray-200 mb-6">
      {TOPICS.map((tab) => {
        const isActive = selectedTopic === tab.value;
        return (
          <button
            key={tab.label}
            type="button"
            onClick={() => onTopicChange(tab.value)}
            className={`px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
              isActive
                ? 'bg-indigo-600 text-white border-b-2 border-indigo-600'
                : 'text-gray-600 hover:text-indigo-600 hover:bg-indigo-50'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export default TopicTabs;
