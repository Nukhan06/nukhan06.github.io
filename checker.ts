import { parser as pythonParser } from "@lezer/python";
import type { Task } from "./tasks";

export type CodeIssue = {
  line?: number;
  type: "syntax" | "logic" | "quality" | "sensor" | "loop";
  title: string;
  explanation: string;
  suggestion: string;
};

export type CheckResult = {
  passed: boolean;
  title: string;
  summary: string;
  issues: CodeIssue[];
  tests: Array<{ label: string; passed: boolean; detail: string }>;
  aiNote?: string;
};

function lineOf(code: string, pattern: RegExp) {
  const index = code.split("\n").findIndex((line) => pattern.test(line));
  return index >= 0 ? index + 1 : undefined;
}

function bracketIssue(code: string): CodeIssue | null {
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const stack: Array<{ char: string; line: number }> = [];
  let quote = "";
  let line = 1;
  for (let i = 0; i < code.length; i += 1) {
    const char = code[i];
    if (char === "\n") line += 1;
    if (quote) {
      if (char === quote && code[i - 1] !== "\\") quote = "";
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (["(", "[", "{"].includes(char)) stack.push({ char, line });
    if (pairs[char]) {
      const last = stack.pop();
      if (!last || last.char !== pairs[char]) {
        return { line, type: "syntax", title: "Жақша жабылмаған немесе реті бұзылған", explanation: `«${char}» жақшасына сәйкес ашылатын жақша табылмады.`, suggestion: "Жақшаларды жұптап, иерархиясын қайта тексеріңіз." };
      }
    }
  }
  if (stack.length) {
    const last = stack[stack.length - 1];
    return { line: last.line, type: "syntax", title: "Ашылған жақша жабылмады", explanation: `«${last.char}» жақшасының жабылатын жұбы жоқ.`, suggestion: `Жолдың соңына сәйкес жабылатын жақшаны қосыңыз.` };
  }
  return null;
}

function pythonSyntaxIssue(code: string): CodeIssue | null {
  let errorFrom = -1;
  pythonParser.parse(code).iterate({
    enter(node) {
      if (errorFrom < 0 && node.type.isError) errorFrom = node.from;
    },
  });
  if (errorFrom < 0) return null;
  const line = code.slice(0, errorFrom).split("\n").length;
  return {
    line,
    type: "syntax",
    title: "Python синтаксисінде қате бар",
    explanation: "Python талдағышы осы жолдағы команда немесе өрнекті дұрыс оқый алмады.",
    suggestion: "Команда жазылуын, қос нүктені, жақшалар мен шегіндіруді тексеріңіз.",
  };
}

export function checkCode(task: Task, source: string): CheckResult {
  const code = source.trim();
  const issues: CodeIssue[] = [];
  if (code.length < 8) {
    issues.push({ type: "syntax", title: "Код әлі толық емес", explanation: "Тексеру үшін функция денесін жазып, нәтижені return арқылы қайтарыңыз.", suggestion: `${task.functionName} функциясының логикасын толықтырыңыз.` });
  }

  const brackets = bracketIssue(code);
  if (brackets) issues.push(brackets);
  const syntax = pythonSyntaxIssue(code);
  if (syntax) issues.push(syntax);

  code.split("\n").forEach((line, index) => {
    const trimmed = line.trim();
    if (/^(def|if|elif|else|for|while|try|except)\b/.test(trimmed) && !trimmed.endsWith(":") && !trimmed.endsWith("\\")) {
      if (!/^(else|try)$/.test(trimmed) || !trimmed.endsWith(":")) {
        issues.push({ line: index + 1, type: "syntax", title: "Конструкция соңында ':' жетіспейді", explanation: "Python-да def, if, for және while блоктары қос нүктемен аяқталуы керек.", suggestion: `${trimmed}:` });
      }
    }
  });

  if (/while\s+(True|1)\s*:/.test(code) && !/\b(break|return)\b/.test(code)) {
    issues.push({ line: lineOf(code, /while\s+(True|1)/), type: "loop", title: "Шексіз цикл қаупі", explanation: "while True циклінде тоқтау шарты немесе break/return көрінбейді. Робот осы циклде қалып қоюы мүмкін.", suggestion: "Қадам лимитін қосыңыз немесе нақты тоқтау шартын жазыңыз." });
  }

  const vagueName = code.match(/def\s+([a-z])\s*\(/);
  if (vagueName) {
    issues.push({ line: lineOf(code, /def\s+[a-z]\s*\(/), type: "quality", title: "Функция атауы түсініксіз", explanation: `«${vagueName[1]}» атауы функцияның не істейтінін түсіндірмейді.`, suggestion: `Мысалы, «${task.functionName}» сияқты мазмұнды атау қолданыңыз.` });
  }

  const meaningfulLines = code.split("\n").map((line) => line.trim()).filter((line) => line.length > 12 && !line.startsWith("#"));
  const repeated = meaningfulLines.find((line, index) => meaningfulLines.indexOf(line) !== index);
  if (repeated) {
    issues.push({ line: lineOf(code, new RegExp(repeated.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))), type: "quality", title: "Қайталанатын код блогы", explanation: "Бірдей жолдар қайталанып тұр. Бұл логиканы көбейтеді және қате ықтималдығын арттырады.", suggestion: "Қайталанатын әрекетті циклге немесе жекке функцияға шығарыңыз." });
  }

  if (/distance\s*==\s*["']/.test(code) || /sensor\s*==\s*["']/.test(code)) {
    issues.push({ line: lineOf(code, /(distance|sensor)\s*==\s*["']/), type: "sensor", title: "Датчик мәні мәтінмен салыстырылған", explanation: "Қашықтық немесе сенсор мәні әдетте сан болады. Мәтінмен салыстыру әрқашан қате нәтиже беруі мүмкін.", suggestion: "Мәнді float() арқылы санға айналдырып, сандық шекпен салыстырыңыз." });
  }

  const tests = task.required.map((token) => {
    const passed = code.includes(token.trim()) && !/^\s*pass\s*$/m.test(code);
    return { label: `${token.trim()} элементі қолданылған`, passed, detail: passed ? "Талап орындалды" : "Бұл элемент кодта табылмады" };
  });
  const missing = task.required.filter((token) => !code.includes(token.trim()));
  if (missing.length) {
    issues.push({ type: "logic", title: "Тапсырма талаптары толық орындалмаған", explanation: `Келесі элементтер жетіспейді: ${missing.map((item) => item.trim()).join(", ")}.`, suggestion: task.summary });
  }
  if (/^\s*pass\s*$/m.test(code)) {
    issues.push({ type: "logic", title: "Функция нәтиже қайтармайды", explanation: "pass тек орын толтырғыш. Ол роботтың әрекетін есептемейді.", suggestion: "pass орнына есептеу логикасын жазып, нәтижені return арқылы қайтарыңыз." });
  }

  const passed = issues.length === 0 && tests.every((test) => test.passed);
  return {
    passed,
    title: passed ? "Код тексеруден өтті" : "Кодта түзету керек жерлер бар",
    summary: passed ? `${task.title} тапсырмасының негізгі талаптары орындалды. Енді шешімді қайта оқып, оңтайлырақ жазуға болады.` : "Қатені жоғарыдан төмен қарап, бірінші нақты түзетуден бастаңыз. Әр түзетуден кейін кодты қайта тексеріңіз.",
    issues,
    tests,
  };
}
