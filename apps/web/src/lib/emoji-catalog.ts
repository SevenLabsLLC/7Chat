export interface EmojiEntry {
  emoji: string;
  name: string;
  keywords: string[];
}

export interface EmojiGroup {
  id: string;
  label: string;
  emoji: EmojiEntry[];
}

type Row = [string, string, ...string[]];

function entries(rows: Row[]): EmojiEntry[] {
  return rows.map(([emoji, name, ...keywords]) => ({ emoji, name, keywords }));
}

export const EMOJI_GROUPS: EmojiGroup[] = [
  {
    id: "smileys",
    label: "Smileys",
    emoji: entries([
      ["😀", "grinning face", "smile", "happy"],
      ["😃", "smiling face", "smile", "happy"],
      ["😄", "grinning face with smiling eyes", "smile", "happy"],
      ["😁", "beaming face", "smile", "grin"],
      ["😆", "grinning squinting face", "laugh"],
      ["😅", "grinning face with sweat", "laugh", "nervous"],
      ["🤣", "rolling on the floor laughing", "lol", "laugh"],
      ["😂", "face with tears of joy", "lol", "laugh", "cry"],
      ["🙂", "slightly smiling face", "smile"],
      ["😉", "winking face", "wink"],
      ["😊", "smiling face with smiling eyes", "blush", "happy"],
      ["😇", "smiling face with halo", "angel"],
      ["🥰", "smiling face with hearts", "love"],
      ["😍", "smiling face with heart-eyes", "love"],
      ["🤩", "star-struck", "excited"],
      ["😘", "face blowing a kiss", "kiss", "love"],
      ["😗", "kissing face", "kiss"],
      ["😋", "face savoring food", "yum"],
      ["😛", "face with tongue", "tongue"],
      ["😜", "winking face with tongue", "joke"],
      ["🤪", "zany face", "wild"],
      ["🤗", "hugging face", "hug"],
      ["🤭", "face with hand over mouth", "oops"],
      ["🤔", "thinking face", "think"],
      ["🤐", "zipper-mouth face", "quiet", "secret"],
      ["😐", "neutral face", "meh"],
      ["😑", "expressionless face", "meh"],
      ["😏", "smirking face", "smirk"],
      ["😒", "unamused face", "annoyed"],
      ["🙄", "face with rolling eyes", "whatever"],
      ["😬", "grimacing face", "awkward"],
      ["😌", "relieved face", "calm"],
      ["😔", "pensive face", "sad"],
      ["😪", "sleepy face", "tired"],
      ["😴", "sleeping face", "tired", "zzz"],
      ["😷", "face with medical mask", "sick"],
      ["🤒", "face with thermometer", "sick"],
      ["🤕", "face with head-bandage", "hurt"],
      ["🤢", "nauseated face", "sick"],
      ["🥵", "hot face", "heat"],
      ["🥶", "cold face", "freeze"],
      ["😵", "dizzy face", "woozy"],
      ["🤯", "exploding head", "mind blown"],
      ["😎", "smiling face with sunglasses", "cool"],
      ["🤓", "nerd face", "glasses"],
      ["😕", "confused face", "unsure"],
      ["😟", "worried face", "concern"],
      ["😮", "face with open mouth", "surprised"],
      ["😲", "astonished face", "shocked"],
      ["😳", "flushed face", "embarrassed"],
      ["🥺", "pleading face", "please"],
      ["😢", "crying face", "sad", "tear"],
      ["😭", "loudly crying face", "sad", "cry"],
      ["😱", "face screaming in fear", "scared"],
      ["😤", "face with steam from nose", "frustrated"],
      ["😡", "pouting face", "angry"],
      ["😠", "angry face", "mad"],
      ["🤬", "face with symbols on mouth", "swear"],
      ["😈", "smiling face with horns", "devil"],
      ["💀", "skull", "dead"],
      ["💩", "pile of poo", "poop"],
      ["🤡", "clown face", "clown"],
      ["👻", "ghost", "boo"],
      ["👽", "alien", "ufo"],
      ["🤖", "robot", "bot"],
    ]),
  },
  {
    id: "people",
    label: "People",
    emoji: entries([
      ["👍", "thumbs up", "yes", "ok", "like"],
      ["👎", "thumbs down", "no", "dislike"],
      ["👌", "ok hand", "okay"],
      ["✌️", "victory hand", "peace"],
      ["🤞", "crossed fingers", "luck"],
      ["🤟", "love-you gesture", "ily"],
      ["🤘", "sign of the horns", "rock"],
      ["👏", "clapping hands", "applause", "clap"],
      ["🙌", "raising hands", "hooray"],
      ["👐", "open hands", "hug"],
      ["🤝", "handshake", "deal"],
      ["🙏", "folded hands", "please", "thanks", "pray"],
      ["💪", "flexed biceps", "strong"],
      ["👋", "waving hand", "hello", "bye"],
      ["👀", "eyes", "look"],
      ["🧠", "brain", "think"],
      ["🧑", "person", "someone"],
      ["👶", "baby", "child"],
      ["💁", "person tipping hand", "info"],
      ["🙋", "person raising hand", "question"],
      ["🤷", "person shrugging", "whatever"],
      ["🤦", "person facepalming", "oops"],
      ["💁‍♂️", "man tipping hand", "info"],
      ["🙅", "person gesturing no", "stop"],
      ["🙆", "person gesturing ok", "yes"],
    ]),
  },
  {
    id: "nature",
    label: "Nature",
    emoji: entries([
      ["🐶", "dog face", "puppy"],
      ["🐱", "cat face", "kitten"],
      ["🐭", "mouse face", "mouse"],
      ["🐹", "hamster", "pet"],
      ["🐰", "rabbit face", "bunny"],
      ["🦊", "fox", "animal"],
      ["🐻", "bear", "animal"],
      ["🐼", "panda", "animal"],
      ["🐨", "koala", "animal"],
      ["🐯", "tiger face", "cat"],
      ["🦁", "lion", "cat"],
      ["🐮", "cow face", "animal"],
      ["🐷", "pig face", "animal"],
      ["🐸", "frog", "animal"],
      ["🐵", "monkey face", "animal"],
      ["🐔", "chicken", "bird"],
      ["🐧", "penguin", "bird"],
      ["🐦", "bird", "tweet"],
      ["🐤", "baby chick", "bird"],
      ["🦄", "unicorn", "magic"],
      ["🐝", "honeybee", "bee"],
      ["🐛", "bug", "caterpillar"],
      ["🦋", "butterfly", "insect"],
      ["🌸", "cherry blossom", "flower", "spring"],
      ["🌹", "rose", "flower"],
      ["🌻", "sunflower", "flower"],
      ["🌺", "hibiscus", "flower"],
      ["🌱", "seedling", "plant"],
      ["🌲", "evergreen tree", "tree"],
      ["🍀", "four leaf clover", "luck"],
      ["🍁", "maple leaf", "fall"],
      ["🍂", "fallen leaf", "autumn"],
      ["🌙", "crescent moon", "night"],
      ["⭐", "star", "night"],
      ["🌟", "glowing star", "sparkle"],
      ["⚡", "high voltage", "lightning", "zap"],
      ["🔥", "fire", "hot", "lit"],
      ["💧", "droplet", "water"],
      ["🌊", "water wave", "ocean"],
      ["🌈", "rainbow", "pride"],
    ]),
  },
  {
    id: "food",
    label: "Food",
    emoji: entries([
      ["🍎", "red apple", "fruit"],
      ["🍊", "tangerine", "orange", "fruit"],
      ["🍋", "lemon", "fruit"],
      ["🍌", "banana", "fruit"],
      ["🍉", "watermelon", "fruit"],
      ["🍇", "grapes", "fruit"],
      ["🍓", "strawberry", "fruit"],
      ["🍑", "peach", "fruit"],
      ["🍒", "cherries", "fruit"],
      ["🥝", "kiwi fruit", "fruit"],
      ["🍅", "tomato", "vegetable"],
      ["🥑", "avocado", "food"],
      ["🥦", "broccoli", "vegetable"],
      ["🌽", "ear of corn", "food"],
      ["🍞", "bread", "toast"],
      ["🧀", "cheese wedge", "food"],
      ["🍔", "hamburger", "burger"],
      ["🍟", "french fries", "food"],
      ["🍕", "pizza", "food"],
      ["🌮", "taco", "food"],
      ["🌯", "burrito", "food"],
      ["🍣", "sushi", "food"],
      ["🍜", "steaming bowl", "noodles", "ramen"],
      ["🍦", "soft ice cream", "dessert"],
      ["🍩", "doughnut", "donut", "dessert"],
      ["🍪", "cookie", "dessert"],
      ["🎂", "birthday cake", "party"],
      ["🍰", "shortcake", "cake", "dessert"],
      ["☕", "hot beverage", "coffee", "tea"],
      ["🍵", "teacup", "tea"],
      ["🥤", "cup with straw", "drink"],
      ["🍺", "beer mug", "drink"],
      ["🍷", "wine glass", "drink"],
    ]),
  },
  {
    id: "activity",
    label: "Activity",
    emoji: entries([
      ["⚽", "soccer ball", "football", "sport"],
      ["🏀", "basketball", "sport"],
      ["🏈", "american football", "sport"],
      ["⚾", "baseball", "sport"],
      ["🎾", "tennis", "sport"],
      ["🏐", "volleyball", "sport"],
      ["🎱", "pool 8 ball", "billiards"],
      ["🏓", "ping pong", "table tennis"],
      ["🎯", "direct hit", "target", "bullseye"],
      ["🎮", "video game", "controller"],
      ["🎲", "game die", "dice"],
      ["🧩", "puzzle piece", "jigsaw"],
      ["🎭", "performing arts", "theater"],
      ["🎨", "artist palette", "art", "paint"],
      ["🎬", "clapper board", "movie"],
      ["🎤", "microphone", "sing"],
      ["🎧", "headphone", "music"],
      ["🎵", "musical note", "music"],
      ["🎶", "musical notes", "music"],
      ["🎸", "guitar", "music"],
      ["🎹", "musical keyboard", "piano"],
      ["🥁", "drum", "music"],
      ["🏆", "trophy", "win"],
      ["🏅", "sports medal", "win"],
      ["🥇", "1st place medal", "gold"],
      ["🎉", "party popper", "celebrate", "tada"],
      ["🎊", "confetti ball", "party"],
    ]),
  },
  {
    id: "travel",
    label: "Travel",
    emoji: entries([
      ["🚗", "automobile", "car"],
      ["🚕", "taxi", "car"],
      ["🚌", "bus", "transit"],
      ["🚓", "police car", "car"],
      ["🚑", "ambulance", "hospital"],
      ["🚒", "fire engine", "truck"],
      ["🚲", "bicycle", "bike"],
      ["🛵", "motor scooter", "bike"],
      ["✈️", "airplane", "flight", "travel"],
      ["🚀", "rocket", "space"],
      ["🛸", "flying saucer", "ufo"],
      ["⛵", "sailboat", "boat"],
      ["🚢", "ship", "boat"],
      ["🏠", "house", "home"],
      ["🏢", "office building", "work"],
      ["🏥", "hospital", "medical"],
      ["🏫", "school", "education"],
      ["🏰", "castle", "building"],
      ["🗽", "statue of liberty", "new york"],
      ["🗼", "tokyo tower", "tower"],
      ["🗻", "mount fuji", "mountain"],
      ["🌋", "volcano", "mountain"],
      ["🏕️", "camping", "tent"],
      ["🏖️", "beach with umbrella", "vacation"],
      ["🌅", "sunrise", "morning"],
      ["🌇", "sunset", "evening"],
      ["🌃", "night with stars", "city"],
      ["🌌", "milky way", "space"],
    ]),
  },
  {
    id: "objects",
    label: "Objects",
    emoji: entries([
      ["⌚", "watch", "time"],
      ["📱", "mobile phone", "phone"],
      ["💻", "laptop", "computer"],
      ["⌨️", "keyboard", "computer"],
      ["🖥️", "desktop computer", "computer"],
      ["📷", "camera", "photo"],
      ["📸", "camera with flash", "photo"],
      ["🎥", "movie camera", "video"],
      ["📺", "television", "tv"],
      ["💡", "light bulb", "idea"],
      ["🔦", "flashlight", "light"],
      ["📚", "books", "read"],
      ["📖", "open book", "read"],
      ["📝", "memo", "note", "write"],
      ["✏️", "pencil", "write"],
      ["📌", "pushpin", "pin"],
      ["📎", "paperclip", "attach"],
      ["📁", "file folder", "files"],
      ["📅", "calendar", "date"],
      ["📦", "package", "box"],
      ["✉️", "envelope", "mail", "email"],
      ["📩", "envelope with arrow", "mail"],
      ["🔒", "locked", "lock", "private"],
      ["🔓", "unlocked", "lock"],
      ["🔑", "key", "password"],
      ["🔨", "hammer", "tool"],
      ["🧰", "toolbox", "tools"],
      ["💊", "pill", "medicine"],
      ["💰", "money bag", "cash"],
      ["💳", "credit card", "pay"],
      ["💎", "gem stone", "diamond"],
      ["🔔", "bell", "notification"],
      ["🔕", "bell with slash", "mute"],
      ["🎁", "wrapped gift", "present"],
    ]),
  },
  {
    id: "symbols",
    label: "Symbols",
    emoji: entries([
      ["❤️", "red heart", "love"],
      ["🧡", "orange heart", "love"],
      ["💛", "yellow heart", "love"],
      ["💚", "green heart", "love"],
      ["💙", "blue heart", "love"],
      ["💜", "purple heart", "love"],
      ["🖤", "black heart", "love"],
      ["🤍", "white heart", "love"],
      ["💔", "broken heart", "sad"],
      ["❣️", "heart exclamation", "love"],
      ["💕", "two hearts", "love"],
      ["💖", "sparkling heart", "love"],
      ["💯", "hundred points", "score", "perfect"],
      ["✅", "check mark button", "yes", "done"],
      ["❌", "cross mark", "no", "wrong"],
      ["❓", "question mark", "help"],
      ["❗", "exclamation mark", "alert"],
      ["⚠️", "warning", "caution"],
      ["🚫", "prohibited", "no", "stop"],
      ["♻️", "recycling symbol", "recycle"],
      ["✳️", "eight spoked asterisk", "star"],
      ["❇️", "sparkle", "star"],
      ["💫", "dizzy", "star"],
      ["✨", "sparkles", "star", "magic"],
      ["🔴", "red circle", "dot"],
      ["🟠", "orange circle", "dot"],
      ["🟡", "yellow circle", "dot"],
      ["🟢", "green circle", "dot"],
      ["🔵", "blue circle", "dot"],
      ["🟣", "purple circle", "dot"],
      ["⚫", "black circle", "dot"],
      ["⚪", "white circle", "dot"],
      ["🔺", "red triangle pointed up", "shape"],
      ["🔻", "red triangle pointed down", "shape"],
    ]),
  },
];

const ALL_EMOJI = EMOJI_GROUPS.flatMap((group) => group.emoji);
const KNOWN = new Set(ALL_EMOJI.map((entry) => entry.emoji));

const RECENT_KEY = "7chat-recent-emoji";
const RECENT_LIMIT = 16;

type EmojiStorage = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): EmojiStorage | null {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function searchEmoji(query: string): EmojiEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  return ALL_EMOJI.filter(
    (entry) => entry.name.includes(needle) || entry.keywords.some((keyword) => keyword.includes(needle)),
  ).slice(0, 64);
}

export function readRecentEmoji(storage: Pick<Storage, "getItem"> | null = defaultStorage()): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && KNOWN.has(item)).slice(0, RECENT_LIMIT);
  } catch {
    return [];
  }
}

export function rememberEmoji(emoji: string, storage: EmojiStorage | null = defaultStorage()): string[] {
  if (!KNOWN.has(emoji)) return readRecentEmoji(storage);
  const next = [emoji, ...readRecentEmoji(storage).filter((item) => item !== emoji)].slice(0, RECENT_LIMIT);
  if (!storage) return next;
  try {
    storage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Quota and private mode leave the in-memory row.
  }
  return next;
}
