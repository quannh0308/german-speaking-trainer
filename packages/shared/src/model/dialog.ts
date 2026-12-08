export interface DialogCharacter {
  name: string;
  voice: string;
}

export interface DialogTurn {
  speaker: 'npc' | 'user';
  german: string;
  english: string;
  prompt?: string;
  expected?: string;
  alternatives?: string[];
}

export interface Dialog {
  id: string;
  level: string;
  scenario: string;
  scenarioEmoji: string;
  characters?: DialogCharacter[];
  turns: DialogTurn[];
}
