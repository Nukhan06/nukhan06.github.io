export type ShopItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  color: string;
  accent: string;
  kind: "base" | "hair" | "hat" | "accessory";
};

export const SHOP_ITEMS: ShopItem[] = [
  { id: "basic", name: "Бастапқы кейіп", description: "Қарапайым адам персонажы және қысқа шаш", price: 0, color: "#e7fec7", accent: "#46705a", kind: "base" },
  { id: "hair", name: "Еркін шаш", description: "Көлемді, толқынды жаңа шаш моделі", price: 25, color: "#f3e5d8", accent: "#704c35", kind: "hair" },
  { id: "cap-mint", name: "Mint кепка", description: "Pyser-дің жұмсақ жасыл кепкасы", price: 40, color: "#e7fec7", accent: "#46705a", kind: "hat" },
  { id: "cap-coral", name: "Coral кепка", description: "Батыл коралл түсті спорт кепка", price: 55, color: "#f9d8df", accent: "#a63c54", kind: "hat" },
  { id: "pirate", name: "Пират повязкасы", description: "Бір көзге тағылатын ертегігі пират таңбашасы", price: 75, color: "#e9e2d5", accent: "#5d4936", kind: "accessory" },
  { id: "headphones", name: "Код гарнитурасы", description: "Терең ойлана код жазатындарға арналған", price: 90, color: "#dce9f7", accent: "#365e8c", kind: "accessory" },
  { id: "knight", name: "Рыцарь шлемі", description: "Багтардан қорғайтын жарқыл металл сауыт", price: 120, color: "#e1e6eb", accent: "#51606d", kind: "hat" },
  { id: "wizard", name: "Код сиқыршысы", description: "Алгоритмдерді жұлдыздармен шешетін қалпақ", price: 150, color: "#e9e2f6", accent: "#6d4f91", kind: "hat" },
  { id: "crown", name: "Алгоритм тәжі", description: "Үлкен оқу жетістіктеріне арналған алтын тәж", price: 180, color: "#f7dfb8", accent: "#9a5b22", kind: "hat" },
];

export type LearningState = {
  completed: number[];
  attempts: Record<number, number>;
  points: number;
  purchased: string[];
  character: string;
  history: Array<{ label: string; points: number; completed: number }>;
};
