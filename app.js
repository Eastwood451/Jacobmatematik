/* jacobmatematik — al logik er almindelig JavaScript uden frameworks. */
(() => {
  "use strict";

  const normalizeUsername = value => String(value || "").trim().normalize("NFC").toLowerCase();
  const STORAGE_KEY = "jacobmatematik-db-v1";
  const TIMER_VISIBILITY_KEY = "jacobmatematik-show-exercise-timer";
  const LEGACY_STORAGE_KEYS = ["matbootcamp-db-v1", "talvaerkstedet-db-v1"];
  const TOPICS = {
    clock: { name: "Lær klokken", icon: "◷", description: "Aflæs uret, og øv minutter i, over, halv og kvart" },
    letters: { name: "Bogstavlæring", icon: "A B C", description: "Find billedet med den rigtige startlyd" },
    numbers: { name: "Tallene", icon: "● ● ●", description: "Tæl figurer og fingre fra 0 til 10" },
    addition: { name: "Plus-drill", icon: "4 + 5", description: "Plus med etcifrede tal" },
    additionColumn: { name: "Plusstykker", icon: "34 + 25", description: "Læg tal sammen lodret trin for trin" },
    marleyAddition: { name: "Godbidder til Marley", icon: "2 + 8", description: "Træk, tæl og læg godbidder sammen med Marley" },
    plusPenalhus: { name: "Plus-penalhus", icon: "5 + 4", description: "Øbbe og Luigi kaster ting — tæl dem og plus" },
    tenFriends: { name: "Luigis 10’er-venner", icon: "6 + 4", description: "Find pizzamakkerne, der tilsammen har 10 slices" },
    subtractionBorrowing: { name: "Minusstykker", icon: "81 − 37", description: "Lån en tier og træk fra trin for trin" },
    subtractionDrill: { name: "Minus-drill", icon: "92 − 7", description: "Minusstykker uden negative svar" },
    basics: { name: "Når 0 og 1 forvirrer", icon: "0 · 1", description: "Regneregler med 0 og 1" },
    multiplication: { name: "Lille tabel", icon: "7 × 8", description: "Gangestykker fra 0×0 til 10×10" },
    multiplicationColumn: { name: "Gangestykker", icon: "31 × 56", description: "Gang tocifrede tal med delprodukter og mente" },
    tableDrill: { name: "Gange-drill", icon: "3 × 4", description: "Udfyld hele 1–9-tabellen på tid" },
    divisionDrill: { name: "Division-drill", icon: "63 ÷ 7", description: "Find den manglende faktor i hele 1–9-tabellen" },
    divisionLollipops: { name: "Divisions-slikkepinde", icon: "9 │ 63", description: "Træk cifret ned og løs divisionen trin for trin" },
    pemdas: { name: "Regnehierarki", icon: "2 + 3 × 4", description: "Gange før plus og minus" },
    negatives: { name: "Negative tal", icon: "−4 + 7", description: "Plus, minus og gange" },
    distributive: { name: "Distributiv lov", icon: "3(4 + 5)", description: "Gang ind i parentesen" },
  };

  const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  const pick = (items) => items[rand(0, items.length - 1)];
  const weightedPick = (items, weightForItem) => {
    const weighted = items.map(item => ({ item, weight:Math.max(0, Number(weightForItem(item)) || 0) }));
    const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
    if (!total) return pick(items);
    let target = Math.random() * total;
    for (const entry of weighted) {
      target -= entry.weight;
      if (target <= 0) return entry.item;
    }
    return weighted[weighted.length - 1].item;
  };
  const shuffle = (items) => {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index--) {
      const otherIndex = rand(0, index);
      [shuffled[index], shuffled[otherIndex]] = [shuffled[otherIndex], shuffled[index]];
    }
    return shuffled;
  };
  const SMALL_TABLES = Array.from({length:11}, (_,index) => index);
  const SINGLE_DIGITS = Array.from({length:10}, (_,index) => index);
  const ORDERED_NUMBER_KEYS = [...SMALL_TABLES.slice(1), 0];
  const TABLE_DRILL_VALUES = Array.from({length:9}, (_,index) => index + 1);
  const COLUMN_ADDITION_LEVELS = [
    {
      key: "foundation",
      name: "Uden tier-overgang",
      tasks: [[12,23],[24,15],[31,28],[42,16],[53,24],[65,23]].map(([a,b]) => ({ key:`${a}+${b}`, a, b })),
    },
    {
      key: "carry",
      name: "Med én tier-overgang",
      tasks: [[26,15],[34,18],[47,16],[58,23],[69,14],[75,16]].map(([a,b]) => ({ key:`${a}+${b}`, a, b })),
    },
    {
      key: "hundreds",
      name: "Med mente til hundredepladsen",
      tasks: [[86,25],[76,35],[68,44],[57,66],[94,27],[85,36]].map(([a,b]) => ({ key:`${a}+${b}`, a, b })),
    },
  ];
  const COLUMN_MULTIPLICATION_EXAMPLES = [{a:31,b:56},{a:21,b:78},{a:31,b:55},{a:21,b:79}];
  const DIVISION_LOLLIPOP_FACTS = TABLE_DRILL_VALUES.flatMap(divisor => TABLE_DRILL_VALUES.map(quotient => ({
    divisor,
    quotient,
    dividend:divisor * quotient,
  })));
  const BORROWING_SUBTRACTION_FACTS = Array.from({length:7}, (_,tensIndex) => tensIndex + 3).flatMap(minuendTens =>
    Array.from({length:9}, (_,ones) => ones).flatMap(minuendOnes =>
      Array.from({length:minuendTens - 2}, (_,subtrahendIndex) => subtrahendIndex + 1).flatMap(subtrahendTens =>
        Array.from({length:9 - minuendOnes}, (_,onesIndex) => ({
          minuendTens,
          minuendOnes,
          subtrahendTens,
          subtrahendOnes:minuendOnes + onesIndex + 1,
        }))
      )
    )
  ).map(fact => ({
    ...fact,
    minuend:fact.minuendTens * 10 + fact.minuendOnes,
    subtrahend:fact.subtrahendTens * 10 + fact.subtrahendOnes,
  }));
  // Alle étcifrede minusstykker uden negative svar samt 10–99 minus 0–9.
  const SUBTRACTION_DRILL_SINGLE_FACTS = SINGLE_DIGITS.flatMap(minuend =>
    Array.from({length:minuend + 1}, (_, subtrahend) => ({ minuend, subtrahend, group:0 }))
  );
  const SUBTRACTION_DRILL_BRIDGE_FACTS = Array.from({length:9}, (_, index) => index + 10).flatMap(minuend =>
    SINGLE_DIGITS.slice(Math.max(0, minuend - 9), Math.min(9, minuend) + 1).map(subtrahend => ({ minuend, subtrahend, group:0 }))
  );
  const SUBTRACTION_DRILL_LEVELS = [
    { name:"Étcifrede minusstykker", hint:"Træk et etcifret tal fra et etcifret tal.", facts:SUBTRACTION_DRILL_SINGLE_FACTS },
    { name:"Til étcifret facit", hint:"Træk et etcifret tal fra 10–18. Svaret skal være etcifret.", facts:SUBTRACTION_DRILL_BRIDGE_FACTS },
    { name:"Blandede minusstykker", hint:"Træk fra uden at gå under nul.", facts:null },
  ];
  const SUBTRACTION_DRILL_ONES_PATTERNS = SINGLE_DIGITS.flatMap(ones =>
    SINGLE_DIGITS.map(subtrahend => ({ ones, subtrahend }))
  );
  const MATRIX_DRILL_TOPICS = new Set(["tableDrill", "divisionDrill"]);
  const DRILL_SESSION_TOPICS = { tableDrill:"tableDrillSession", divisionDrill:"divisionDrillSession" };
  const LETTER_ITEMS = [
    ["A","abe","a-abe.webp"],["B","bæver","b-baever.webp"],["C","cacao","c-cacao.webp"],
    ["D","delfin","d-delfin.webp"],["E","egern","e-egern.webp"],["F","fisk","f-fisk.webp"],
    ["G","gris","g-gris.webp"],["H","hund","h-hund.webp"],["I","isbjørn","i-isbjoern.webp"],
    ["J","jaguar","j-jaguar.webp"],["K","kat","k-kat.webp"],["L","løve","l-loeve.webp"],
    ["M","mus","m-mus.webp"],["N","næsehorn","n-naesehorn.webp"],["O","orm","o-orm.webp"],
    ["P","pingvin","p-pingvin.webp"],["Q","quokka","q-quokka.webp"],["R","ræv","r-raev.webp"],
    ["S","sæl","s-sael.webp"],["T","tiger","t-tiger.webp"],["U","ugle","u-ugle.webp"],
    ["V","vaskebjørn","v-vaskebjoern.webp"],["W","wok","w-wok.webp"],["X","xylofon","x-xylofon.webp"],
    ["Y","yver","y-yver.webp"],["Z","zebra","z-zebra.webp"],["Æ","æsel","ae-aesel.webp"],
    ["Ø","økse","oe-oekse.webp"],["Å","ål","aa-aal.webp"],
  ].map(([letter,word,file]) => ({
    letter,
    word,
    image:`assets/letters/${file}`,
    audio:`assets/letters/audio/${file.replace(/\.webp$/, ["L","N"].includes(letter) ? "-v2.mp3" : ".mp3")}?v=20261009-letters3`,
  }));
  const LETTER_KEYS = LETTER_ITEMS.map(item => item.letter);
  let activeLetterAudio = null;
  const ERLING_AUDIO_CLIPS = [
    "assets/figurer/audio/erling-hvad-skal-jeg-bruge-det-til.mp3",
    "assets/figurer/audio/erling-det-er-kedeligt.mp3",
    "assets/figurer/audio/erling-det-er-kun-skyer-der-regner.mp3",
    "assets/figurer/audio/erling-tal-er-for-tumper.mp3",
    "assets/figurer/audio/erling-kloge-mennesker-er-dumme.mp3",
    "assets/figurer/audio/erling-jeg-kan-godt-jeg-gider-bare-ikke.mp3",
    "assets/figurer/audio/erling-det-er-dumt-at-oeve-sig.mp3",
    "assets/figurer/audio/erling-jo-mindre-du-ved.mp3?v=20261007-lyd1",
    "assets/figurer/audio/erling-jeg-hader-dem-der-kan.mp3",
    "assets/figurer/audio/erling-hold-op-med-at-oeve-dig.mp3",
    "assets/figurer/audio/erling-giv-nu-bare-op.mp3",
    "assets/figurer/audio/erling-kom-og-vaer-sur.mp3",
    "assets/figurer/audio/erling-din-matematik-er-staerk.mp3",
  ];
  let activeErlingAudio = null;
  let lastErlingAudioIndex = -1;
  const KAPTAJN_AUDIO_CLIP = "assets/figurer/audio/kaptajn-tyggegummi-og-regnestykker.mp3";
  let activeKaptajnAudio = null;
  const LUIGI_AUDIO_CLIP = "assets/figurer/audio/luigi-nummer-treogtres.mp3?v=20261008-luigi63b";
  let activeLuigiAudio = null;
  const SPEED_DRILLS = new Set(["numbers", "addition", "subtractionDrill", "multiplication", "tableDrill", "divisionDrill"]);
  const LUIGI_SURPRISE_LINES = [
    "Mamma mia! 6 × 8 = 48!",
    "7 × 9 = 63 — pizza klar!",
    "Multiplikation med ekstra ost!",
    "Perfetto! Endnu en pizza!",
  ];
  let luigiSurpriseIndex = 0;
  let luigiSurpriseTimer = null;
  let divisionLollipopDeck = [];
  let divisionLollipopDrag = null;
  let borrowingSubtractionDeck = [];
  let borrowingSubtractionFirstTask = true;
  let borrowingSubtractionDrag = null;
  let negativeNumberLine = null;
  let columnAdditionDrag = null;
  let columnMultiplicationDrag = null;
  const makeTask = (topic, expression, answer, hint = "", options = {}) => ({ topic, expression, answer, hint, ...options });

  /* Hvert emne er et selvstændigt modul med generate, calculate og evaluate. */
  const MathModules = {
    letters: {
      generate(level, user) {
        const assigned = (user?.assignedLetters || LETTER_KEYS).filter(letter => LETTER_KEYS.includes(letter));
        const targetLetter = pick(assigned.length ? assigned : LETTER_KEYS);
        const target = LETTER_ITEMS.find(item => item.letter === targetLetter) || LETTER_ITEMS[0];
        const distractors = shuffle(LETTER_ITEMS.filter(item => item.letter !== target.letter)).slice(0,3);
        const letterDistractors = shuffle(LETTER_ITEMS.filter(item => item.letter !== target.letter)).slice(0,3);
        return makeTask("letters", target.letter, target.letter, "", { target, phase:"learn", choices:shuffle([target,...distractors]), letterChoices:shuffle([target,...letterDistractors]) });
      },
      calculate: letter => letter,
      evaluate: (answer, task) => answer === task.answer,
    },
    numbers: {
      generate(level, user) {
        // Antallet vælges blandt lærerens tal. Sølv vises halvt så ofte,
        // og guld vises en tiendedel så ofte som et endnu ikke lært tal.
        const assigned = (user?.assignedNumbers || SMALL_TABLES).filter(number => SMALL_TABLES.includes(number));
        const available = assigned.length ? assigned : SMALL_TABLES;
        const grouped = numberValueStats(user || { results:[] });
        const count = weightedPick(available, number => numberPracticeWeight(numberMastery(grouped.get(String(number)) || [])));
        const shapes = Array.from({length:count}, () => pick(["circle", "square", "triangle", "diamond"]));
        const countingMode = Math.random() < .5 ? "shapes" : "hands";
        const hint = countingMode === "hands" ? "Tæl fingrene på hænderne." : "Tæl figurerne i feltet.";
        return makeTask("numbers", `Antal ${count}`, count, hint, { count, shapes, countingMode });
      },
      calculate: count => count,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
    addition: {
      generate(level, user) {
        // Begge led vælges kun blandt de tal, læreren har markeret.
        const assignedFirst = (user?.assignedAddends || SINGLE_DIGITS).filter(number => SINGLE_DIGITS.includes(number));
        const assignedSecond = (user?.assignedAddendSeconds || SINGLE_DIGITS).filter(number => SINGLE_DIGITS.includes(number));
        const a = pick(assignedFirst.length ? assignedFirst : SINGLE_DIGITS);
        const b = pick(assignedSecond.length ? assignedSecond : SINGLE_DIGITS);
        return makeTask("addition", `${a} + ${b}`, this.calculate(a, b));
      },
      calculate: (a, b) => a + b,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
    additionColumn: {
      generate(level, user) {
        const levelIndex = additionColumnLevelIndex(user || { results:[] });
        const levelData = COLUMN_ADDITION_LEVELS[levelIndex];
        const stats = additionColumnStats(user || { results:[] });
        const unfinished = levelData.tasks.filter(item => additionColumnCorrectCount(stats.get(item.key)) < 2);
        const pool = unfinished.length ? unfinished : levelData.tasks;
        const selected = weightedPick(pool, item => Math.max(1, 2 - additionColumnCorrectCount(stats.get(item.key))));
        return makeTask("additionColumn", `${selected.a} + ${selected.b}`, selected.a + selected.b, "", {
          ...selected,
          levelIndex,
          phase:"answer",
          input:"",
          columnIndex:0,
          carries:[],
          placed:{},
          selectedToken:null,
          resultDigits:String(selected.a + selected.b).split("").reverse().map(Number),
        });
      },
      calculate: (a, b) => a + b,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
    subtractionBorrowing: {
      generate() {
        let fact;
        if (borrowingSubtractionFirstTask) {
          fact = BORROWING_SUBTRACTION_FACTS.find(item => item.minuend === 81 && item.subtrahend === 37);
          borrowingSubtractionFirstTask = false;
        } else {
          if (!borrowingSubtractionDeck.length) borrowingSubtractionDeck = shuffle(BORROWING_SUBTRACTION_FACTS.filter(item => item.minuend !== 81 || item.subtrahend !== 37));
          fact = borrowingSubtractionDeck.pop();
        }
        return makeTask("subtractionBorrowing", `${fact.minuend} − ${fact.subtrahend}`, fact.minuend - fact.subtrahend, "", {
          ...fact,
          borrowedMinuendTens:fact.minuendTens - 1,
          borrowedOnes:fact.minuendOnes + 10,
          stage:"ones-check",
          borrowed:false,
          onesAnswer:"",
          tensAnswer:"",
          mistakes:0,
          stepError:"",
        });
      },
      calculate: (minuend, subtrahend) => minuend - subtrahend,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
    subtractionDrill: {
      generate(level, user) {
        const learner=user || { results:[]};
        if (state.subtractionDrillTroubles) {
          const troubleFacts=syncSubtractionDrillTroubles(learner);
          if (!troubleFacts.length) return null;
          const fact=pick(troubleFacts);
          if (fact.type === "ones") {
            const tens=rand(1,9), minuend=tens * 10 + fact.ones;
            return makeTask("subtractionDrill", `${minuend} − ${fact.subtrahend}`, minuend - fact.subtrahend, "Øv de stykker, der har drillet.", { minuend, subtrahend:fact.subtrahend, group:tens });
          }
          return makeTask("subtractionDrill", `${fact.minuend} − ${fact.subtrahend}`, fact.minuend - fact.subtrahend, "Øv de stykker, der har drillet.", fact);
        }
        const levelIndex=subtractionDrillLevelIndex(learner);
        if (levelIndex < 2) {
          const currentLevel=SUBTRACTION_DRILL_LEVELS[levelIndex];
          const grouped=subtractionDrillPairStats(learner);
          const fact=weightedPick(currentLevel.facts, candidate => {
            const mastery=drillMastery(grouped.get(levelIndex === 0 ? `${candidate.minuend}-${candidate.subtrahend}` : `ones:${candidate.minuend % 10}-${candidate.subtrahend}`) || []);
            return mastery.learned ? .15 : mastery.streak ? 1.4 : 4;
          });
          return makeTask("subtractionDrill", `${fact.minuend} − ${fact.subtrahend}`, fact.minuend - fact.subtrahend, currentLevel.hint, { ...fact, subtractionDrillLevel:levelIndex });
        }
        const grouped=subtractionDrillPairStats(learner);
        // Tocifrede opgaver bruger ét-mønster-mastery, étcifrede bruger det eksakte par.
        const twoDigit=Math.random() < .72;
        if (twoDigit) {
          const patternWeight=pattern => {
            const mastery=drillMastery(grouped.get(`ones:${pattern.ones}-${pattern.subtrahend}`) || []);
            return mastery.learned ? .15 : mastery.streak ? 1.4 : 4;
          };
          const pattern=weightedPick(SUBTRACTION_DRILL_ONES_PATTERNS, patternWeight);
          const tens=rand(1, 9);
          const minuend=tens * 10 + pattern.ones;
          return makeTask("subtractionDrill", `${minuend} − ${pattern.subtrahend}`, minuend - pattern.subtrahend, SUBTRACTION_DRILL_LEVELS[levelIndex].hint, { minuend, subtrahend:pattern.subtrahend, group:tens, subtractionDrillLevel:levelIndex });
        }
        const singleWeight=fact => {
          const mastery=drillMastery(grouped.get(`${fact.minuend}-${fact.subtrahend}`) || []);
          return mastery.learned ? .15 : mastery.streak ? 1.4 : 4;
        };
        const fact=weightedPick(SUBTRACTION_DRILL_SINGLE_FACTS, singleWeight);
        return makeTask("subtractionDrill", `${fact.minuend} − ${fact.subtrahend}`, fact.minuend - fact.subtrahend, SUBTRACTION_DRILL_LEVELS[levelIndex].hint, { ...fact, subtractionDrillLevel:levelIndex });
      },
      calculate: (minuend, subtrahend) => minuend - subtrahend,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
    basics: {
      generate(level) {
        const number = rand(2, level === 1 ? 9 : level === 2 ? 20 : 50);
        const rules = [
          () => makeTask("basics", `${number} × 0`, 0),
          () => makeTask("basics", `0 × ${number}`, 0),
          () => makeTask("basics", `${number} × 1`, number),
          () => makeTask("basics", `1 × ${number}`, number),
          () => makeTask("basics", `${number} ÷ 1`, number),
          () => makeTask("basics", `${number} ÷ ${number}`, 1),
          () => makeTask("basics", `${number} : ${number}`, 1),
          () => makeTask("basics", `${number}/${number}`, 1, "", { fractionNumber:number }),
          () => makeTask("basics", `0 ÷ ${number}`, 0),
          () => makeTask("basics", `${number} ÷ 0`, "undefined", "Vælg det svar, der passer til reglen.", { answerType:"undefined" }),
          () => makeTask("basics", `0 ÷ 0`, "undefined", "Vælg det svar, der passer til reglen.", { answerType:"undefined" }),
        ];
        return pick(rules)();
      },
      calculate: (a, operation, b) => operation === "×" ? a * b : b === 0 ? "undefined" : a / b,
      evaluate: (answer, task) => task.answerType === "undefined" ? (answer === "Kan ikke beregnes" || answer === "Cannot be calculated") : Number(answer) === task.answer,
    },
    multiplication: {
      generate(level, user) {
        // Første faktor vælges kun blandt de tabeller, læreren har markeret.
        const assigned = (user?.assignedTables || SMALL_TABLES).filter(number => SMALL_TABLES.includes(number));
        const a = pick(assigned.length ? assigned : SMALL_TABLES), b = rand(0, 10);
        return makeTask("multiplication", `${a} × ${b}`, this.calculate(a, b));
      },
      calculate: (a, b) => a * b,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
multiplicationColumn: {
      generate(level,user) {
        const done=(user?.results||[]).filter(item=>item.topic==="multiplicationColumn" && item.correct).length;
        const pair=COLUMN_MULTIPLICATION_EXAMPLES[done % COLUMN_MULTIPLICATION_EXAMPLES.length];
        return makeTask("multiplicationColumn",`${pair.a} × ${pair.b}`,pair.a*pair.b,"",{
          ...pair,stepIndex:0,placed:{},stageDone:{},selectedSource:null,stepError:"",mistakes:0,saving:false,
        });
      },
      calculate:(a,b)=>a*b,
      evaluate:(answer,task)=>Number(answer)===task.answer,
    },
    tableDrill: {
      generate() {
        const row = pick(TABLE_DRILL_VALUES), column = pick(TABLE_DRILL_VALUES);
        return makeTask("tableDrill", `${row} × ${column}`, row * column, "", { row, column });
      },
      calculate: (a, b) => a * b,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
    divisionDrill: {
      generate() {
        const knownFactor = pick(TABLE_DRILL_VALUES), quotient = pick(TABLE_DRILL_VALUES);
        return makeTask("divisionDrill", `${knownFactor * quotient} ÷ ${knownFactor}`, quotient, "", { knownFactor, quotient, dividend:knownFactor * quotient });
      },
      calculate: (dividend, divisor) => dividend / divisor,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
    divisionLollipops: {
      generate() {
        if (!divisionLollipopDeck.length) divisionLollipopDeck = shuffle(DIVISION_LOLLIPOP_FACTS);
        const fact = divisionLollipopDeck.pop();
        const digits = String(fact.dividend).split("").map(Number);
        const twoDigit = digits.length === 2;
        return makeTask("divisionLollipops", `${fact.dividend} ÷ ${fact.divisor}`, fact.quotient, "", {
          ...fact,
          digits,
          twoDigit,
          stage:twoDigit ? "leading-zero" : "quotient",
          leadingAnswer:"",
          quotientAnswer:"",
          pulledDown:false,
          stepError:"",
          resultCorrect:null,
          pizzaVariant:rand(1, 3),
        });
      },
      calculate: (dividend, divisor) => dividend / divisor,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
    pemdas: {
      generate(level) {
        if (level === 1) {
          const a = rand(1, 10), b = rand(2, 6), c = rand(2, 6);
          return makeTask("pemdas", `${a} + ${b} × ${c}`, this.calculate(a, "+", b, "×", c), "Gang før plus.");
        }
        if (level === 2) {
          const a = rand(2, 9), b = rand(2, 8), c = rand(1, 8), op = pick(["+", "−"]);
          return makeTask("pemdas", `${a} × ${b} ${op} ${c}`, this.calculate(a, "×", b, op, c), "Regn gangeleddet først.");
        }
        const a = rand(2, 6), b = rand(1, 7), c = rand(2, 5), d = rand(1, 8);
        return makeTask("pemdas", `(${a} + ${b}) × ${c} − ${d}`, (a + b) * c - d, "Parentesen kommer først.");
      },
      calculate(a, op1, b, op2, c) {
        const apply = (x, op, y) => op === "+" ? x + y : op === "−" ? x - y : x * y;
        if (op1 === "×") return apply(apply(a, op1, b), op2, c);
        return apply(a, op1, apply(b, op2, c));
      },
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
    negatives: {
      generate(level, user, example) {
        const limit = level === 1 ? 6 : level === 2 ? 10 : 15;
        const signs = pick([[1,1],[1,-1],[-1,1],[-1,-1]]);
        const [a, op, b] = example || [rand(1, limit) * signs[0], pick(level === 1 ? ["+", "−"] : ["+", "−", "×"]), rand(1, limit) * signs[1]];
        const shownB = b < 0 ? `(${b})` : b;
        const hint = op === "×" ? "Se på fortegnene først." : "Tænk på en tallinje.";
        return makeTask("negatives", `${a} ${op} ${shownB}`, this.calculate(a, op, b), hint, { a, op, b });
      },
      calculate: (a, op, b) => op === "+" ? a + b : op === "−" ? a - b : a * b,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
    distributive: {
      generate(level) {
        const outer = rand(2, level === 3 ? 9 : 5), a = rand(2, level === 1 ? 6 : 10), b = rand(1, level === 3 ? 12 : 7);
        const minus = level === 3 && Math.random() > .55;
        const expression = `${outer} × (${a} ${minus ? "−" : "+"} ${b})`;
        return makeTask("distributive", expression, this.calculate(outer, a, minus ? -b : b), `${outer}×${a} ${minus ? "−" : "+"} ${outer}×${b}`);
      },
      calculate: (outer, a, b) => outer * a + outer * b,
      evaluate: (answer, task) => Number(answer) === task.answer,
    },
  };

  function seedResults(profile) {
    const patterns = {
      strong: { accuracy: .92, time: [2.4, 5.3] },
      steady: { accuracy: .74, time: [5.2, 9.4] },
      needsWork: { accuracy: .48, time: [9.2, 14.8] },
      new: { accuracy: .65, time: [6.5, 11.2] },
    };
    const results = [];
    const numberExamples = [3,7,5,9,2,8,4,10,6,1,0];
    const additionExamples = [[4,5],[5,4],[7,2],[2,7],[6,3],[3,6],[8,1],[1,8],[5,3],[3,5]];
    const multiplicationExamples = [[7,9],[9,7],[6,8],[8,6],[4,7],[7,4],[3,9],[9,3],[5,8],[8,5],[2,6],[6,2]];
    const negativeExamples = [[3,"+",4],[3,"+",-4],[-3,"+",4],[-3,"+",-4],[5,"−",2],[5,"−",-2],[-5,"−",2],[-5,"−",-2],[3,"×",4],[3,"×",-4],[-3,"×",4],[-3,"×",-4]];
    Object.keys(TOPICS).filter(topic=>MathModules[topic]).forEach((topic, topicIndex) => {
      const p = patterns[profile[topic] || "steady"];
      const sampleCount = topic === "negatives" ? negativeExamples.length : 8 + topicIndex;
      for (let i = 0; i < sampleCount; i++) {
        const number = numberExamples[i % numberExamples.length];
        const addition = additionExamples[i % additionExamples.length];
        const pair = multiplicationExamples[i % multiplicationExamples.length];
        const negative = negativeExamples[i % negativeExamples.length];
        const task = topic === "numbers"
          ? makeTask("numbers", `Antal ${number}`, number)
          : topic === "addition"
          ? makeTask("addition", `${addition[0]} + ${addition[1]}`, addition[0] + addition[1])
          : topic === "multiplication"
          ? makeTask("multiplication", `${pair[0]} × ${pair[1]}`, pair[0] * pair[1])
          : topic === "negatives"
          ? makeTask("negatives", `${negative[0]} ${negative[1]} ${negative[2] < 0 ? `(${negative[2]})` : negative[2]}`, MathModules.negatives.calculate(...negative))
          : MathModules[topic].generate(2);
        const correct = ((i * 17 + topicIndex * 7) % 100) / 100 < p.accuracy;
        const sampleTime = +(p.time[0] + ((i * 13) % 10) / 10 * (p.time[1] - p.time[0])).toFixed(1);
        results.push({ topic, problem: task.expression, correct, answer: correct ? task.answer : task.answer + 2, correctAnswer: task.answer, responseTime:SPEED_DRILLS.has(topic) ? Math.min(10, sampleTime) : sampleTime, timestamp: new Date(Date.now() - (results.length + 1) * 36e5 * 9).toISOString() });
      }
    });
    return results;
  }

  function defaultDatabase() {
    return {
      classes: [{ id:"c1", name:"Demoklasse" }],
      users: [],
    };
  }

  function loadDatabase() {
    try {
      const legacyStorageKey = LEGACY_STORAGE_KEYS.find(key => localStorage.getItem(key));
      const stored = localStorage.getItem(STORAGE_KEY) || (legacyStorageKey ? localStorage.getItem(legacyStorageKey) : null);
      if (stored && !localStorage.getItem(STORAGE_KEY)) localStorage.setItem(STORAGE_KEY, stored);
      return JSON.parse(stored) || defaultDatabase();
    }
    catch { return defaultDatabase(); }
  }
  function loadTimerVisibility() {
    try { return sessionStorage.getItem(TIMER_VISIBILITY_KEY) === "true"; }
    catch { return false; }
  }
  function normalizeDatabase(database, includeLocalSchoolData = true) {
    if (!Array.isArray(database.classes) || !database.classes.length) database.classes = includeLocalSchoolData
      ? [{id:"c1",name:"7.A"},{id:"c2",name:"8.B"}]
      : [{id:`c-${Date.now().toString(36)}`,name:"Min klasse"}];
    const validIds = new Set(database.classes.map(item => item.id));
    (database.users || []).filter(user => user.role === "student").forEach(user => {
      if (!validIds.has(user.classId) && !(user.classId == null && !includeLocalSchoolData)) user.classId = ["s3","s4"].includes(user.id) && validIds.has("c2") ? "c2" : database.classes[0].id;
      if (!Array.isArray(user.assignedTables) || !user.assignedTables.length) user.assignedTables = [...SMALL_TABLES];
      user.assignedTables = [...new Set(user.assignedTables.map(Number).filter(number => SMALL_TABLES.includes(number)))].sort((a,b)=>a-b);
      if (!Array.isArray(user.assignedNumbers) || !user.assignedNumbers.length) user.assignedNumbers = [...SMALL_TABLES];
      user.assignedNumbers = [...new Set(user.assignedNumbers.map(Number).filter(number => SMALL_TABLES.includes(number)))].sort((a,b)=>a-b);
      if (!Array.isArray(user.assignedAddends) || !user.assignedAddends.length) user.assignedAddends = [...SINGLE_DIGITS];
      user.assignedAddends = [...new Set(user.assignedAddends.map(Number).filter(number => SINGLE_DIGITS.includes(number)))].sort((a,b)=>a-b);
      if (!Array.isArray(user.assignedAddendSeconds) || !user.assignedAddendSeconds.length) user.assignedAddendSeconds = [...SINGLE_DIGITS];
      user.assignedAddendSeconds = [...new Set(user.assignedAddendSeconds.map(Number).filter(number => SINGLE_DIGITS.includes(number)))].sort((a,b)=>a-b);
      if (!Array.isArray(user.assignedLetters) || !user.assignedLetters.length) user.assignedLetters = [...LETTER_KEYS];
      user.assignedLetters = LETTER_KEYS.filter(letter => user.assignedLetters.includes(letter));
    });
    return database;
  }
  let db = normalizeDatabase(loadDatabase());
  const state = { user: null, view: "login", selectedTopic: "mixed", task: null, taskStartedAt: 0, answered: false, questionNumber: 1, sessionCorrect: 0, sessionAnswers: [], matrixDrill:null, subtractionConfirmationMode:"enter", subtractionDrillTroubles:null, showExerciseTimer:loadTimerVisibility(), expandedStudent: "s1", activeClassId:null, teacherTopicDetail: null, studentFormOpen: false, classRenameFormOpen: false, studentProfileNotice:"" };
  const app = document.getElementById("app");
  const backend = window.JacobBackend;
  const usingCentralDatabase = Boolean(backend?.configured);

  // Practice access and Jacob's teacher preview are independent of authorization roles.
  const isJacobProfile = () => state.user?.id === "c8b8e1c4-3264-40e9-a43d-0eb6214a0183" && state.user.role === "teacher";
  const isStudentView = () => isJacobProfile() && Boolean(window.JacobStudentView?.active());
  const isFractionTester = () => isJacobProfile() && !isStudentView();
  const gameModuleEnabled = user => Boolean(user?.id && ["student","teacher","guest"].includes(user.role));
  const canLearnFractions = () => gameModuleEnabled(state.user);
  let jacobFrontend = false;
  let switchingJacobView = false;
  let moduleReturnView = null;
  const homeView = () => state.user?.role === "teacher" && !jacobFrontend ? "teacher" : "student";
  function returnFromModule() {
    state.view = moduleReturnView === "sandbox" && canUseSandbox() ? "sandbox" : homeView();
    moduleReturnView = null;
    render(); window.scrollTo(0,0);
  }
  let disposeFractionLesson = null;
  let disposeMarley = null;
  let disposeTenFriends = null;
  const canPlayTenFriends = () => gameModuleEnabled(state.user);
  function leaveTenFriends() { disposeTenFriends?.(); disposeTenFriends = null; }
  let disposeMarleyAddition = null;
  const canPlayMarleyAddition = () => gameModuleEnabled(state.user);
  function leaveMarleyAddition() { disposeMarleyAddition?.(); disposeMarleyAddition = null; }
  let disposeClock = null;
  const canLearnClock = () => gameModuleEnabled(state.user);
  function leaveClock() { disposeClock?.(); disposeClock = null; }
  async function renderClock() { syncTrackedExercise();
    leaveClock();
    if (!canLearnClock()) { state.view=homeView(); render(); return; }
    app.innerHTML=`${header()}<div id="clock-root"><p class="seo-loading" data-module-loading>Indlæser uret...</p></div>`;
    try {
      if (!(await ensureModule("clock", "clock"))) return;
    } catch (error) {
      console.error(error);
      app.innerHTML=moduleLoadError("Uret kunne ikke indlæses. Prøv igen.");
      return;
    }
    const learner=state.user;
    disposeClock=window.JacobClock.mount(document.getElementById("clock-root"), {
      user:learner,
      async onResult(result) {
        if(state.user!==learner) throw new Error("Brugeren er skiftet.");
        learner.results.push(result);
        try {
          if(learner.role==='teacher'||learner.role==='guest') return;
          if(usingCentralDatabase) result.remoteId=await appendCurrentPracticeResult(result);
          else await save();
        } catch(error) {
          const index=learner.results.indexOf(result);
          if(index>=0) learner.results.splice(index,1);
          throw error;
        }
      },
      onExit() { leaveClock(); returnFromModule(); }
    });
  }
  function clockCard() {
    return canLearnClock() ? `<button type="button" class="topic-card clock-home-card" data-action="clock"><span class="clock-card-art" aria-hidden="true"><svg viewBox="0 0 160 104" role="img"><path d="M80 12A40 40 0 0 0 80 92" fill="#dce9ff" stroke="#4267a9" stroke-width="2"/><path d="M80 12A40 40 0 0 1 80 92" fill="#ffe2df" stroke="#c9524a" stroke-width="2"/><circle cx="80" cy="52" r="40" fill="none" stroke="#51476a" stroke-width="2.5"/><path d="M80 52L80 20" stroke="#51476a" stroke-width="4" stroke-linecap="round"/><path d="M80 52L101 68" stroke="#51476a" stroke-width="6" stroke-linecap="round"/><circle cx="80" cy="52" r="4" fill="#51476a"/><text x="38" y="56" text-anchor="middle" font-size="9" font-weight="800" fill="#365b9b">MINUTTER</text><text x="38" y="67" text-anchor="middle" font-size="12" font-weight="900" fill="#365b9b">I</text><text x="122" y="56" text-anchor="middle" font-size="9" font-weight="800" fill="#b84640">MINUTTER</text><text x="122" y="67" text-anchor="middle" font-size="10" font-weight="900" fill="#b84640">OVER</text></svg></span><span class="clock-card-copy"><strong>Lær klokken</strong><small>Hvad er klokken? Øv minutter i, over, halv og kvart.</small></span></button>` : "";
  }
  function moduleApiReady(name) {
    if (name === "incoming") return !!window.JacobIncoming && !!window.JacobIncomingCore && !!window.THREE;
    if (name === "equations") return !!window.JacobEquations;
    if (name === "clock") return !!window.JacobClock;
    if (name === "marley") return !!window.MarleyMath;
    if (name === "marley-addition") return !!window.MarleyAddition;
    if (name === "plus-penalhus") return !!window.PlusPenalhus;
    if (name === "ten-friends") return !!window.LuigiTenFriends;
    if (name === "foodtruck") return !!window.LuigiFoodtruck;
    if (name === "learn-fractions") return !!window.JacobFractionLesson && !!window.JacobFractionFinish;
    if (name === "obbe-coach") return !!window.ObbeCoach;
    if (name === "skak") return !!window.JacobSkak;
    if (name === "angles") return !!window.JacobAngles && !!window.JacobAnglesCore;
    if (name === "fraction-runner") return !!window.JacobBrokLoeb && !!window.JacobBrokLoebCore;
    if (name === "angle-battleship") return !!window.JacobAngleBattleship && !!window.JacobAnglesCore;
    if (name === "angle-dennis") return !!window.JacobAngleDennis && !!window.JacobAnglesCore;
    if (name === "angle-ninja") return !!window.JacobAngleNinja && !!window.JacobAnglesCore;
    if (name === "angle-words") return !!window.JacobAngleWords && !!window.JacobAnglesCore;
    if (name === "angle-stop") return !!window.JacobAngleStop && !!window.JacobAnglesCore;
    if (name === "negatives") return typeof NegativeNumberLine === "function";
    return false;
  }
  async function ensureModule(name, view) {
    // Tests and preloaded pages may already expose the game API without JacobModules.
    if (!moduleApiReady(name)) {
      if (!window.JacobModules?.load) throw new Error("Module loader mangler");
      await window.JacobModules.load(name);
    }
    return !view || state.view === view;
  }
  function moduleLoadError(message) {
    return `${header()}<div class="page"><section class="loading-card"><p>${message}</p><button class="btn" type="button" data-action="home">Tilbage</button></section></div>`;
  }
  async function renderMarleyAddition() { syncTrackedExercise();
    leaveMarleyAddition();
    if (!canPlayMarleyAddition()) { state.view=state.user?.role === "teacher" ? "teacher" : "student"; render(); return; }
    app.innerHTML=`${header()}<div id="marley-addition-root"><p class="seo-loading" data-module-loading>Indlæser...</p></div>`;
    try {
      if (!(await ensureModule("marley-addition", "marley-addition"))) return;
    } catch (error) {
      console.error(error);
      app.innerHTML = moduleLoadError("Godbidder til Marley kunne ikke indlæses. Prøv igen.");
      return;
    }
    const learner=state.user;
    disposeMarleyAddition=window.MarleyAddition.mount(document.getElementById("marley-addition-root"), {
      user:learner,
      async onResult(result) {
        if(state.user!==learner) throw new Error("Brugeren er skiftet.");
        learner.results.push(result);
        try {
          if(learner.role==='teacher'||learner.role==='guest') return;
          if(usingCentralDatabase) result.remoteId=await appendCurrentPracticeResult(result);
          else await save();
        } catch(error) {
          const index=learner.results.indexOf(result);
          if(index>=0)learner.results.splice(index,1);
          throw error;
        }
      },
      onExit() { leaveMarleyAddition(); state.view=state.user?.role==='teacher'&&!jacobFrontend ? "teacher" : "student"; render(); window.scrollTo(0,0); }
    });
  }
  let disposePlusPenalhus = null;
  const canPlayPlusPenalhus = () => gameModuleEnabled(state.user);
  function leavePlusPenalhus() { disposePlusPenalhus?.(); disposePlusPenalhus = null; }
  async function renderPlusPenalhus() { syncTrackedExercise();
    leavePlusPenalhus();
    if (!canPlayPlusPenalhus()) { state.view=state.user?.role === "teacher" ? "teacher" : "student"; render(); return; }
    app.innerHTML=`${header()}<div id="plus-penalhus-root"><p class="seo-loading" data-module-loading>Indlæser...</p></div>`;
    try {
      if (!(await ensureModule("plus-penalhus", "plus-penalhus"))) return;
    } catch (error) {
      console.error(error);
      app.innerHTML = moduleLoadError("Plus-penalhus kunne ikke indlæses. Prøv igen.");
      return;
    }
    const learner=state.user;
    disposePlusPenalhus=window.PlusPenalhus.mount(document.getElementById("plus-penalhus-root"), {
      user:learner,
      async onResult(result) {
        if(state.user!==learner) throw new Error("Brugeren er skiftet.");
        learner.results.push(result);
        try {
          if(learner.role==='teacher'||learner.role==='guest') return;
          if(usingCentralDatabase) result.remoteId=await appendCurrentPracticeResult(result);
          else await save();
        } catch(error) {
          const index=learner.results.indexOf(result);
          if(index>=0)learner.results.splice(index,1);
          throw error;
        }
      },
      onExit() { leavePlusPenalhus(); state.view=state.user?.role==='teacher'&&!jacobFrontend ? "teacher" : "student"; render(); window.scrollTo(0,0); }
    });
  }
  async function renderTenFriends() { syncTrackedExercise();
    leaveTenFriends();
    if (!canPlayTenFriends()) { state.view=state.user?.role === "teacher" ? "teacher" : "student"; render(); return; }
    app.innerHTML=`${header()}<div id="pizza-friends-root"><p class="seo-loading" data-module-loading>Indlæser...</p></div>`;
    try {
      if (!(await ensureModule("ten-friends", "ten-friends"))) return;
    } catch (error) {
      console.error(error);
      app.innerHTML = moduleLoadError("Luigis 10'er-venner kunne ikke indlæses. Prøv igen.");
      return;
    }
    const learner=state.user;
    disposeTenFriends=window.LuigiTenFriends.mount(document.getElementById("pizza-friends-root"), {
      user:learner,
      async onResult(result) {
        if(state.user!==learner) throw new Error("Brugeren er skiftet.");
        learner.results.push(result);
        try {
          if(learner.role==='teacher'||learner.role==='guest') return;
          if(usingCentralDatabase) result.remoteId=await appendCurrentPracticeResult(result);
          else await save();
        } catch(error) {
          const index=learner.results.indexOf(result);
          if(index>=0)learner.results.splice(index,1);
          throw error;
        }
      },
      onExit() { leaveTenFriends(); state.view=state.user?.role==='teacher'&&!jacobFrontend ? "teacher" : "student"; render(); window.scrollTo(0,0); }
    });
  }
  function tenFriendsCard() {
    return canPlayTenFriends() ? `<button type="button" class="topic-card pf-friends-card" data-action="ten-friends"><span class="topic-icon">6 + 4 = 10</span><strong>Luigis 10’er-venner</strong><small>Find pizzamakkerne, og bær pizzaen sammen.</small></button>` : "";
  }
  function marleyAdditionCard() {
    return canPlayMarleyAddition() ? `<button type="button" class="topic-card ma-addition-card" data-action="marley-addition"><span class="topic-icon">2 + 8</span><strong>Godbidder til Marley</strong><small>Træk kødben og hapser. Tæl dem, og gør Marley glad!</small><img src="assets/figurer/marley-alive.webp" alt="" width="125" height="125" loading="lazy"></button>` : "";
  }
  function plusPenalhusCard() {
    return canPlayPlusPenalhus() ? `<button type="button" class="topic-card pp-penalhus-card" data-action="plus-penalhus"><span class="topic-icon">5 + 4</span><strong>Plus-penalhus</strong><small>Klik på Øbbe og Luigi. Tæl tingene, og plus!</small><span class="pp-card-art" aria-hidden="true"><img src="assets/figurer/obbe-ovdig.png" alt="" width="110" height="110" loading="lazy"><img src="assets/figurer/luigi-laekkermat-cutout.webp" alt="" width="110" height="130" loading="lazy"></span></button>` : "";
  }
  // Skak er udgivet til alle brugerroller. Gæster kan spille lokalt mod computeren; online kræver fortsat login.
  const canPlaySkak = () => gameModuleEnabled(state.user);
  let disposeSkak = null;
  function leaveSkak() { disposeSkak?.(); disposeSkak = null; }
  async function renderSkak() { syncTrackedExercise();
    leaveSkak();
    if (!canPlaySkak()) { state.view=state.user?.role === "teacher" ? "teacher" : "student"; render(); return; }
    app.innerHTML=`${header()}<div id="skak-root"><p class="seo-loading" data-module-loading>Indlæser...</p></div>`;
    try {
      if (!(await ensureModule("skak", "skak"))) return;
    } catch (error) {
      console.error(error);
      app.innerHTML = moduleLoadError("Skak kunne ikke indlæses. Prøv igen.");
      return;
    }
    disposeSkak=window.JacobSkak.mount(document.getElementById("skak-root"), {
      user:state.user,
      backend,
      onExit() { leaveSkak(); returnFromModule(); }
    });
  }
  function skakCard() {
    return canPlaySkak() ? `<button type="button" class="topic-card skak-card" data-action="skak"><span class="topic-icon">♞ 7 × 8</span><strong>Skak</strong><small>Regn for at købe dit træk. Sværere stykker giver ekstra brikker.</small></button>` : "";
  }
  // Vinkler: samme gating som skak/klokken (student/teacher/guest). Ligger under Andre genveje.
  // Beta: Vinkler er kun synlig for Jacobs profiler (som Skak i #50). Andre elever, lærere, gæster og ikke-loggede ser intet; ?start=angles falder tilbage til normal start.
  const ANGLES_PROFILE_IDS = new Set(["c8b8e1c4-3264-40e9-a43d-0eb6214a0183", "3af639de-b0e0-496a-a5b7-b732e49d1fa7"]);
  const canLearnAngles = () => gameModuleEnabled(state.user);
  let disposeAngles = null;
  function leaveAngles() { disposeAngles?.(); disposeAngles = null; state.anglesStart = null; }
  async function renderAngles() { syncTrackedExercise();
    const anglesStart=state.anglesStart || null;
    leaveAngles();
    if (!canLearnAngles()) { state.view=state.user?.role === "teacher" ? "teacher" : "student"; render(); return; }
    app.innerHTML=`${header()}<div id="angles-root"><p class="seo-loading" data-module-loading>Indlæser...</p></div>`;
    try {
      if (!(await ensureModule("angles", "angles"))) return;
    } catch (error) {
      console.error(error);
      app.innerHTML = moduleLoadError("Vinkler kunne ikke indlæses. Prøv igen.");
      return;
    }
    const learner=state.user;
    disposeAngles=window.JacobAngles.mount(document.getElementById("angles-root"), {
      user:learner,
      start:anglesStart,
      publicOnly: !Boolean(learner?.id && ANGLES_PROFILE_IDS.has(learner.id)),
      async onResult(result) {
        if(state.user!==learner) throw new Error("Brugeren er skiftet.");
        learner.results.push(result);
        try {
          if(learner.role==='teacher'||learner.role==='guest') return;
          if(usingCentralDatabase) result.remoteId=await appendCurrentPracticeResult(result);
          else await save();
        } catch(error) {
          const index=learner.results.indexOf(result);
          if(index>=0)learner.results.splice(index,1);
          throw error;
        }
      },
      onComplete() { markTrackedExerciseComplete(); },
      onExit() { leaveAngles(); returnFromModule(); }
    });
  }
  function anglesCard() {
    return canLearnAngles() ? `<button type="button" class="topic-card angles-card" data-action="angles"><span class="topic-icon">∠ 90°</span><strong>Vinkler</strong><small>Lær vinkler, slagskibe, Dennis, Villy-ninja og vinkel-ord.</small></button>` : "";
  }
  // Brøk-løb (Subway Surfers-agtigt brøkløb med Øbbe). RUNNER_PUBLIC åbner det for alle, der kan spille de andre spil (elev, lærer og gæst). Sæt flaget til false for at lukke det til Jacobs profiler igen. ?start=runner klikker [data-action=fraction-runner] (banneret står først, kortet har samme action).
  const RUNNER_PROFILE_IDS = new Set(["c8b8e1c4-3264-40e9-a43d-0eb6214a0183", "3af639de-b0e0-496a-a5b7-b732e49d1fa7"]);
  const RUNNER_PUBLIC = true;
  const canPlayRunner = () => RUNNER_PUBLIC ? gameModuleEnabled(state.user) : !isStudentView() && Boolean(state.user?.id && RUNNER_PROFILE_IDS.has(state.user.id) && ["teacher","student"].includes(state.user.role));
  // Skak-banneret vises for alle, der kan spille skak. Sæt flaget til false for kun at vise det sammen med Brøk-løb.
  const SKAK_BANNER_PUBLIC = true;
  const canSeeSkakBanner = () => SKAK_BANNER_PUBLIC ? canPlaySkak() : canPlayRunner();
  let disposeRunner = null;
  function leaveRunner() { disposeRunner?.(); disposeRunner = null; }
  async function renderRunner() { syncTrackedExercise();
    leaveRunner();
    if (!canPlayRunner()) { state.view=state.user?.role === "teacher" ? "teacher" : "student"; render(); return; }
    app.innerHTML=`${header()}<div id="brok-loeb-root"><p class="seo-loading" data-module-loading>Indlæser...</p></div>`;
    try {
      if (!(await ensureModule("fraction-runner", "fraction-runner"))) return;
    } catch (error) {
      console.error(error);
      app.innerHTML = moduleLoadError("Brøk-løb kunne ikke indlæses. Prøv igen.");
      return;
    }
    const learner=state.user;
    disposeRunner=window.JacobBrokLoeb.mount(document.getElementById("brok-loeb-root"), {
      user:learner,
      async onResult(result) {
        if(state.user!==learner) throw new Error("Brugeren er skiftet.");
        learner.results.push(result);
        try {
          if(learner.role==='teacher'||learner.role==='guest') return;
          if(usingCentralDatabase) result.remoteId=await appendCurrentPracticeResult(result);
          else await save();
        } catch(error) {
          const index=learner.results.indexOf(result);
          if(index>=0)learner.results.splice(index,1);
          throw error;
        }
      },
      onComplete() { markTrackedExerciseComplete(); },
      onExit() { leaveRunner(); returnFromModule(); }
    });
  }
  function runnerCard() {
    return canPlayRunner() ? `<button type="button" class="topic-card runner-card" data-action="fraction-runner"><span class="topic-icon">🏃 ½</span><strong>Brøk-løb</strong><small>Løb med Øbbe – svar på brøkregler, når Erling, Dummo, Gunnar og Else spærrer vejen.</small></button>` : "";
  }
  const appendCurrentPracticeResult = async result => {
    if (isGuest()) return null; // Guest sessions are memory-only and must never reach Supabase.
    if (isStudentView()) { window.JacobStudentView.save(); return null; }
    if (isFractionTester()) return null; // Teacher preview is session-only; never impersonate a student.
    const remoteId=await backend.appendResult(state.user.id, result);
    if (!isLocalStudent() && result?.correct === true && TOPICS[result?.topic]) {
      window.setTimeout(() => refreshPracticeLeaderboard({ prompt:true }), 0);
    }
    return remoteId;
  };
  function leaveFractionLesson() {
    disposeFractionLesson?.(); disposeFractionLesson = null;
  }
  async function renderFractionLesson() { syncTrackedExercise();
    leaveFractionLesson();
    if (!canLearnFractions()) { state.view = state.user?.role === "teacher" ? "teacher" : "student"; render(); return; }
    jacobFrontend = isFractionTester() || isStudentView();
    app.innerHTML = `${header()}<div id="fraction-lesson-root"><p class="seo-loading" data-module-loading>Indlæser...</p></div>`;
    try {
      if (!(await ensureModule("learn-fractions", "learn-fractions"))) return;
    } catch (error) {
      console.error(error);
      app.innerHTML = moduleLoadError("Brøkregning kunne ikke indlæses. Prøv igen.");
      return;
    }
    disposeFractionLesson = window.JacobFractionLesson.mount(document.getElementById("fraction-lesson-root"), {
      user: state.user,
      onExit() { leaveFractionLesson(); state.view=state.user?.role === "teacher" && !jacobFrontend ? "teacher" : "student"; render(); window.scrollTo(0,0); },
    });
  }
  async function renderMarley() { syncTrackedExercise();
    if (!isFractionTester()) { state.view=homeView(); render(); return; }
    disposeMarley?.();
    app.innerHTML = `${header()}<div id="marley-root"><p class="seo-loading" data-module-loading>Indlæser...</p></div>`;
    try {
      if (!(await ensureModule("marley", "marley"))) return;
    } catch (error) {
      console.error(error);
      app.innerHTML = moduleLoadError("Marley kunne ikke indlæses. Prøv igen.");
      return;
    }
    disposeMarley = window.MarleyMath.mount(document.getElementById("marley-root"), {onExit() { disposeMarley?.(); disposeMarley=null; returnFromModule(); }});
  }
  // Incoming! (Kaptajn Kvadratrod). INCOMING_PUBLIC åbner det for alle, der kan spille de andre spil (elev, lærer og gæst), også i «Se som elev». Sæt flaget til false for at lukke det til Jacobs profiler igen. ?start=incoming klikker [data-action=incoming].
  const INCOMING_PUBLIC = true;
  const canPlayIncoming = () => INCOMING_PUBLIC ? gameModuleEnabled(state.user) : !isStudentView() && Boolean(state.user?.id && ANGLES_PROFILE_IDS.has(state.user.id) && ["teacher", "student"].includes(state.user.role));
  function incomingCard() {
    return canPlayIncoming() ? `<button type="button" class="topic-card incoming-card" data-action="incoming"><span class="topic-icon">Σ 360°</span><strong>Incoming! Et spil om vinkler!</strong><small>Fyr! Beskyt Kaptajn Kvadratrod mod flyvende dummerter.</small></button>` : "";
  }
  let disposeIncoming = null;
  function leaveIncoming() { disposeIncoming?.(); disposeIncoming = null; }
  async function renderIncoming() {
    leaveIncoming();
    if (!canPlayIncoming()) { state.view=homeView(); render(); return; }
    const learner=state.user;
    app.innerHTML=`${header()}<div id="incoming-root"><p class="seo-loading" data-module-loading>Indlæser Incoming...</p></div>`;
    try {
      if (!(await ensureModule("incoming", "incoming")) || !canPlayIncoming() || state.user !== learner) return;
      disposeIncoming=window.JacobIncoming.mount(document.getElementById("incoming-root"), {
        onExit() { leaveIncoming(); returnFromModule(); }
      });
    } catch(error) { console.error(error); app.innerHTML=moduleLoadError("Incoming kunne ikke indlæses. Prøv igen."); }
  }
  let disposeEquations = null;
  function leaveEquations() { disposeEquations?.(); disposeEquations = null; }
  async function renderEquations() {
    leaveEquations();
    if (!isFractionTester()) { state.view=homeView(); render(); return; }
    app.innerHTML=`${header()}<div id="equations-root"><p class="seo-loading">Indlæser...</p></div>`;
    try {
      if (!(await ensureModule("equations", "equations")) || !isFractionTester()) return;
      disposeEquations=window.JacobEquations.mount(document.getElementById("equations-root"), {
        onExit() { leaveEquations(); returnFromModule(); }
      });
    } catch(error) { console.error(error); app.innerHTML=moduleLoadError("Ligninger kunne ikke indlæses. Prøv igen."); }
  }
  const canUseSandbox = () => isFractionTester();
  function renderSandbox() { syncTrackedExercise();
    if (!canUseSandbox()) { state.view=homeView(); render(); return; }
    app.innerHTML = `${header()}<div class="page sandbox-page"><section class="sandbox-head"><div><span class="eyebrow">Udvikling</span><h1>Sandbox</h1><p>Her prøver du moduler, før de udgives til eleverne.</p></div><button type="button" class="btn secondary" data-action="home">← Tilbage</button></section><section class="sandbox-grid" aria-label="Moduler under udvikling"><button type="button" class="sandbox-card" data-action="incoming"><span class="sandbox-icon" aria-hidden="true">Σ</span><span class="sandbox-tag">Nyt 3D-spil</span><strong>Incoming! Et spil om vinkler!</strong><span>Fyr, og beskyt Kaptajn Kvadratrod med vinkler fra 0° til 360°.</span></button><button type="button" class="sandbox-card" data-action="equations"><span class="sandbox-icon" aria-hidden="true">⚖</span><span class="sandbox-tag">Under udvikling</span><strong>Ligninger</strong><span>Find x med en vægt i ligevægt.</span></button>${isFractionTester() ? `<button type="button" class="sandbox-card" data-action="marley"><span class="sandbox-icon" aria-hidden="true">🐶</span><span class="sandbox-tag">Under udvikling</span><strong>Marleys butik</strong><span>Regn, tjen mønter, og klæd Marley på.</span></button>` : ""}${canPlaySkak() ? `<button type="button" class="sandbox-card" data-action="skak"><span class="sandbox-icon" aria-hidden="true">♞</span><span class="sandbox-tag">Beta</span><strong>Skak</strong><span>Spil mod computeren eller test online med en kampkode.</span></button>` : ""}${canLearnAngles() ? `<button type="button" class="sandbox-card" data-action="angles"><span class="sandbox-icon" aria-hidden="true">∠</span><span class="sandbox-tag">Beta</span><strong>Vinkler</strong><span>Lektion og hub for alle vinkelspil.</span></button><button type="button" class="sandbox-card" data-action="angles" data-angles-start="battleship"><span class="sandbox-icon" aria-hidden="true">🚢</span><span class="sandbox-tag">Spil</span><strong>Vinkel-slagskibe</strong><span>Tryk hurtigt på den rigtige vinkel og sænk skibe.</span></button><button type="button" class="sandbox-card" data-action="angles" data-angles-start="dennis"><span class="sandbox-icon" aria-hidden="true">🐧</span><span class="sandbox-tag">Spil</span><strong>Dennis med bind for øjnene</strong><span>Drej og gå – find fisken på kortet.</span></button><button type="button" class="sandbox-card" data-action="angles" data-angles-start="ninja"><span class="sandbox-icon" aria-hidden="true">🥷</span><span class="sandbox-tag">Spil</span><strong>Villy Vinkelninja</strong><span>Fruit Ninja-snit: swipe den rigtige vinkel.</span></button><button type="button" class="sandbox-card" data-action="angles" data-angles-start="words"><span class="sandbox-icon" aria-hidden="true">📝</span><span class="sandbox-tag">Spil</span><strong>Vinkel-ord</strong><span>Spids, ret, stump eller lige?</span></button><button type="button" class="sandbox-card" data-action="angles" data-angles-start="stop"><span class="sandbox-icon" aria-hidden="true">🎯</span><span class="sandbox-tag">Spil</span><strong>Ram vinklen</strong><span>Stop den åbnende vinkel tættest på målet.</span></button>` : ""}${isFractionTester() ? `<a class="sandbox-card" href="marley-3d-preview.html"><span class="sandbox-icon" aria-hidden="true">🐾</span><span class="sandbox-tag">Grafikprøve</span><strong>Marley i 3D</strong><span>Separat prøve af modellen og bevægelserne.</span></a>` : ""}</section></div>`;
  }
  function jacobViewButton() {
    if (isStudentView()) return "";
    const studentButton = isJacobProfile() ? '<button type="button" class="btn secondary" data-action="student-view" data-i18n-key="student_view_enter">Se som elev</button>' : "";
    const sandboxLink=canUseSandbox() ? `<button type="button" class="btn secondary sandbox-link" data-action="sandbox" aria-current="${state.view === "sandbox" ? "page" : "false"}">Sandbox</button>` : "";
    if (!isFractionTester()) return sandboxLink;
    return `${studentButton}${sandboxLink}<button type="button" class="jacob-view-switch" data-action="toggle-jacob-view" role="switch" aria-checked="${jacobFrontend}" aria-label="Front-end" title="Skift mellem front-end og back-end"><span class="jacob-view-option ${jacobFrontend ? "active" : ""}">Front-end</span><span class="jacob-view-option ${!jacobFrontend ? "active" : ""}">Back-end</span></button>`;
  }
  function fractionPilotCard() {
    return canLearnFractions() ? `<button type="button" class="topic-card fraction-pilot-card" data-action="learn-fractions"><span class="topic-icon">½ : ¾</span><strong>Lær brøkregning</strong><small>Find regnearten, og vælg den rigtige regneregel.</small></button>` : "";
  }

  const GUEST_TOPICS = new Set(Object.keys(TOPICS));
  const isGuest = () => state.user?.role === "guest";
  const isLocalStudent = () => state.user?.resultStorage === "local";
  const createGuest = () => ({
    id:`guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`,
    role:"guest", username:"guest", name:"Gæst", results:[],
    assignedNumbers:[...SMALL_TABLES], assignedTables:[...SMALL_TABLES],
    assignedAddends:[...SINGLE_DIGITS], assignedAddendSeconds:[...SINGLE_DIGITS],
    assignedLetters:[...LETTER_KEYS],
  });
  const UNASSIGNED_CLASS_ID = "__unassigned__";
  const inActiveClass = user => state.activeClassId === UNASSIGNED_CLASS_ID ? user.classId == null : user.classId === state.activeClassId;
  let remoteSaveQueue = Promise.resolve();
  let signupBusy = false;
  const registrations = { open:false, rows:[], search:"", offset:0, more:false, loading:false, error:"", notice:"", request:0 };
  const siteSuggestions = { open:false, rows:[], loading:false, error:"", notice:"", request:0, sortKey:"created_at", sortDir:"desc" };
  const practiceLeaderboard = { rows:[], status:null, loading:false, promptOpen:false, request:0 };
  let matrixDrillTimerId = null;
  let teacherLiveTimerId = null;
  let teacherLiveRefreshInFlight = false;
  let teacherResultsSignature = "";
  let teacherResultsCursor = null;
  const save = () => {
    if (isStudentView()) { window.JacobStudentView.save(); return Promise.resolve(); }
    if (isGuest()) return Promise.resolve(); // Guest progress disappears when the session ends.
    if (!usingCentralDatabase) { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); return Promise.resolve(); }
    if (state.user?.role !== "teacher") return Promise.resolve();
    remoteSaveQueue = remoteSaveQueue
      .then(() => backend.saveSchoolState(db, state.user.id))
      .catch(error => { console.error("Synkronisering mislykkedes", error); });
    return remoteSaveQueue;
  };
  const currentResultsSignature = () => db.users
    .filter(user => user.role === "student")
    .flatMap(user => [`user:${user.id}`, ...(user.results || []).map(result => `${user.id}:${result.remoteId || `${result.timestamp}:${result.problem}`}`)])
    .sort()
    .join("|");
  function setTeacherLiveStatus(kind, text) {
    const indicator=document.getElementById("teacher-live-status");
    if (!indicator) return;
    indicator.className=`teacher-live-status ${kind}`;
    indicator.lastElementChild.textContent=text;
  }
  async function refreshTeacherResults() {
    if (!usingCentralDatabase || state.user?.role !== "teacher" || state.view !== "teacher" || teacherLiveRefreshInFlight || document.hidden) return;
    teacherLiveRefreshInFlight=true;
    try {
      const teacherId = state.user.id;
      const school = await backend.loadSchoolState(teacherId);
      if (state.user?.id !== teacherId || state.view !== "teacher") return;
      // Add newly registered students without overwriting an editor or unsaved choices.
      const knownUsers = new Set(db.users.map(user => user.id));
      const newcomers = normalizeDatabase({ classes:db.classes, users:(school.users || []).filter(user => user.role === "student" && !knownUsers.has(user.id)) }, false).users;
      db.users.push(...newcomers.map(user => ({ ...user, results:[] })));
      const rows=await backend.loadResults(teacherResultsCursor);
      if (state.user?.id !== teacherId || state.view !== "teacher") return;
      // Do not skip results if an account appeared between the two requests.
      if (rows.length && rows.every(row => db.users.some(user => user.id === row.studentId))) teacherResultsCursor=rows[rows.length-1].createdAt;
      const existingIds=new Set(db.users.flatMap(user=>(user.results || []).map(result=>result.remoteId)).filter(Boolean));
      rows.forEach(({studentId,createdAt,...result})=>{
        if (existingIds.has(result.remoteId)) return;
        const student=db.users.find(user=>user.id===studentId && user.role==="student");
        if (student) student.results.push(result);
      });
      const nextSignature=currentResultsSignature();
      if (nextSignature !== teacherResultsSignature) {
        // Lad læreren skrive elevoplysninger færdig, selv når nye resultater
        // strømmer ind og normalt ville genopbygge hele lærerportalen.
        if (document.activeElement?.closest?.("#student-profile-form, #self-registered-panel") || registrations.loading) return;
        teacherResultsSignature=nextSignature;
        const scrollTop=window.scrollY;
        renderTeacher();
        requestAnimationFrame(()=>window.scrollTo({top:scrollTop,left:0,behavior:"auto"}));
      }
      setTeacherLiveStatus("online","Live · opdateret nu");
    } catch (error) {
      setTeacherLiveStatus("offline","Forbindelsen afbrudt · prøver igen");
      console.error("Live-resultater kunne ikke hentes",error);
    } finally { teacherLiveRefreshInFlight=false; }
  }
  function startTeacherLiveUpdates() {
    if (!usingCentralDatabase || state.user?.role !== "teacher" || teacherLiveTimerId) return;
    teacherResultsSignature=currentResultsSignature();
    teacherLiveTimerId=window.setInterval(refreshTeacherResults,2000);
    refreshTeacherResults();
  }
  function stopTeacherLiveUpdates() {
    if (teacherLiveTimerId) window.clearInterval(teacherLiveTimerId);
    teacherLiveTimerId=null; teacherLiveRefreshInFlight=false; teacherResultsSignature=""; teacherResultsCursor=null;
  }
  const escapeHtml = (value) => String(value).replace(/[&<>'"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
  // Den faktiske svartid bruges til læring. Farveskalaer kan stadig afrunde visuelt ved 10 sekunder.
  const recordedTime = (result) => Math.max(0, Number(result.responseTime) || 0);
  const isPracticeResult = result => Boolean(TOPICS[result?.topic]) && !Object.values(DRILL_SESSION_TOPICS).includes(result?.topic);
  const progressResetTime = (user, topic) => {
    const resetAt=new Date(user?.progressResetAt?.[topic] || 0).getTime();
    return Number.isFinite(resetAt) ? resetAt : 0;
  };
  // En nulstilling starter en ny fremskridtsperiode. De gamle resultater bliver
  // liggende, så hvert historisk heatmap fortsat kan genskabes.
  const practiceResults = user => (user.results || []).filter(result => {
    if (!isPracticeResult(result)) return false;
    const resetAt=progressResetTime(user,result.topic);
    return !resetAt || new Date(result.timestamp).getTime() > resetAt;
  });

  /* De seneste 20 svar pr. emne styrer nøjagtighed, tid, niveau og vægt. */
  function getStats(user, topic) {
    const items = practiceResults(user).filter(r => r.topic === topic).slice(-20);
    if (!items.length) return { count:0, accuracy:0, avgTime:0, level:1, weight:1.5, status:"new" };
    const accuracy = items.filter(r => r.correct).length / items.length;
    const avgTime = items.reduce((sum, r) => sum + recordedTime(r), 0) / items.length;
    if (accuracy > .85 && avgTime < 5) return { count:items.length, accuracy, avgTime, level:3, weight:.65, status:"strong" };
    if (accuracy < .60 || avgTime > 10) return { count:items.length, accuracy, avgTime, level:1, weight:2.2, status:"weak" };
    return { count:items.length, accuracy, avgTime, level:2, weight:1.1, status:"medium" };
  }
  function chooseWeightedTopic(user) {
    const pool = Object.keys(TOPICS).filter(topic => MathModules[topic] && !MATRIX_DRILL_TOPICS.has(topic)).map(topic => ({ topic, weight:getStats(user, topic).weight }));
    let pointer = Math.random() * pool.reduce((sum, item) => sum + item.weight, 0);
    for (const item of pool) { pointer -= item.weight; if (pointer <= 0) return item.topic; }
    return pool[0].topic;
  }

  let disposeFoodtruck = null;
  function leaveFoodtruck() {
    disposeFoodtruck?.(); disposeFoodtruck = null;
    document.body.classList.remove("foodtruck-active");
  }
  async function renderFoodtruck() { syncTrackedExercise();
    leaveFoodtruck();
    if (!state.user || isGuest()) return renderLogin();
    document.body.classList.add("foodtruck-active");
    app.innerHTML = `${header()}<div id="foodtruck-root"><p class="seo-loading" data-module-loading>Indlæser...</p></div>`;
    try {
      if (!(await ensureModule("foodtruck", "foodtruck"))) return;
    } catch (error) {
      console.error(error);
      document.body.classList.remove("foodtruck-active");
      app.innerHTML = moduleLoadError("Luigis Foodtruck kunne ikke indlæses. Prøv igen.");
      return;
    }
    disposeFoodtruck = window.LuigiFoodtruck.mount(document.getElementById("foodtruck-root"));
  }
  function header() {
    document.body.classList.add("site-authenticated");
    window.JacobStudentView?.bind(state.user, () => document.dispatchEvent(new CustomEvent("jm-exit-student-view")));
    const userLabel = isStudentView() ? escapeHtml(state.user.name) : isFractionTester() && jacobFrontend ? "Jacob · Front-end" : state.user.role === "teacher" ? "Lærer" : isGuest() ? "Gæst" : `${escapeHtml(state.user.name)} · Elev`;
    const passwordButton = state.user.role === "student" ? `<button class="btn ghost" data-action="change-password">Skift adgangskode</button>` : "";
    const deleteAccountButton = usingCentralDatabase && !isGuest() ? `<button class="btn ghost" type="button" data-action="delete-account" data-i18n-key="ui_delete_account">Slet konto</button>` : "";
    return `<header class="topbar"><div class="brand"><span class="brand-mark">∑</span><span>jacobmatematik</span></div><div class="top-actions"><button type="button" class="btn secondary" data-install-app>Installer som app</button><span class="user-pill">${userLabel}</span>${passwordButton}${deleteAccountButton}${jacobViewButton()}<button class="btn ghost" data-action="logout">Log ud</button></div></header>`;
  }
  function openDeleteAccountDialog() {
    if (!state.user || isGuest() || !usingCentralDatabase) return;
    document.getElementById("delete-account-dialog")?.remove();
    const teacher = state.user.role === "teacher";
    const dialog = document.createElement("dialog");
    dialog.id = "delete-account-dialog";
    dialog.setAttribute("aria-labelledby", "delete-account-title");
    dialog.innerHTML = `<h2 id="delete-account-title" data-i18n-key="ui_delete_account_title">Slet konto</h2><p data-i18n-key="${teacher ? "ui_delete_account_teacher" : "ui_delete_account_student"}">${teacher ? "Har du stadig elever, bliver kontoen ikke slettet. Deres konti og resultater bliver. Har du ingen elever, slettes din lærerprofil og dine klasselister." : "Din konto, dit navn og dine resultater hos læreren slettes. Læreren kan ikke længere se dig. Resultater på denne enhed, som hører til kontoen, slettes også. Andre elevers data røres ikke. En skakkamp du er med i, slettes for begge, fordi kampen ligger på profilerne."}</p><label for="delete-account-username" data-i18n-key="ui_delete_account_username">Dit brugernavn</label><input id="delete-account-username" name="username" autocomplete="username" autocapitalize="none" required><label for="delete-account-password" data-i18n-key="ui_delete_account_password">Din adgangskode</label><input id="delete-account-password" name="password" type="password" autocomplete="current-password" required><p id="delete-account-error" role="alert"></p><div class="student-manager-buttons"><button class="btn danger" type="button" data-action="confirm-delete-account" data-i18n-key="ui_delete_account_confirm">Slet kontoen permanent</button><button class="btn secondary" type="button" data-action="close-delete-account" data-i18n-key="ui_delete_account_cancel">Annuller</button></div><p><a href="/slet-konto.html" data-i18n-key="ui_delete_account_web">Du kan også slette kontoen på slet-konto-siden.</a></p>`;
    dialog.style.cssText = "max-width:32rem;border:0;border-radius:16px;padding:24px";
    document.body.append(dialog);
    if (!dialog.open) dialog.showModal();
    dialog.querySelector("#delete-account-username")?.focus();
  }
  function stopErlingAudio() {
    if (activeErlingAudio) {
      activeErlingAudio.pause();
      activeErlingAudio.currentTime=0;
      activeErlingAudio=null;
    }
    document.querySelector("[data-erling-audio]")?.classList.remove("is-speaking");
  }
  function playErlingAudio(card) {
    stopKaptajnAudio();
    stopLuigiAudio();
    stopErlingAudio();
    const choices=ERLING_AUDIO_CLIPS.map((_,index)=>index).filter(index=>index!==lastErlingAudioIndex);
    const nextIndex=pick(choices.length ? choices : ERLING_AUDIO_CLIPS.map((_,index)=>index));
    lastErlingAudioIndex=nextIndex;
    const audio=new Audio(ERLING_AUDIO_CLIPS[nextIndex]);
    activeErlingAudio=audio;
    card.classList.add("is-speaking");
    const finish=()=>{
      if (activeErlingAudio===audio) activeErlingAudio=null;
      card.classList.remove("is-speaking");
    };
    audio.addEventListener("ended",finish,{once:true});
    audio.addEventListener("error",finish,{once:true});
    audio.play().catch(finish);
  }
  function stopLuigiAudio() {
    if (activeLuigiAudio) {
      activeLuigiAudio.pause();
      activeLuigiAudio.currentTime=0;
      activeLuigiAudio=null;
    }
    document.querySelector("[data-luigi-audio]")?.classList.remove("is-speaking");
  }
  function playLuigiAudio(card) {
    stopErlingAudio();
    stopKaptajnAudio();
    stopLuigiAudio();
    const audio=new Audio(LUIGI_AUDIO_CLIP);
    activeLuigiAudio=audio;
    card.classList.add("is-speaking");
    const finish=()=>{
      if (activeLuigiAudio===audio) activeLuigiAudio=null;
      card.classList.remove("is-speaking");
    };
    audio.addEventListener("ended",finish,{once:true});
    audio.addEventListener("error",finish,{once:true});
    audio.play().catch(finish);
  }
  function stopKaptajnAudio() {
    if (activeKaptajnAudio) {
      activeKaptajnAudio.pause();
      activeKaptajnAudio.currentTime=0;
      activeKaptajnAudio=null;
    }
    document.querySelector("[data-kaptajn-audio]")?.classList.remove("is-speaking");
  }
  function playKaptajnAudio(card) {
    stopErlingAudio();
    stopLuigiAudio();
    stopKaptajnAudio();
    const audio=new Audio(KAPTAJN_AUDIO_CLIP);
    activeKaptajnAudio=audio;
    card.classList.add("is-speaking");
    const finish=()=>{
      if (activeKaptajnAudio===audio) activeKaptajnAudio=null;
      card.classList.remove("is-speaking");
    };
    audio.addEventListener("ended",finish,{once:true});
    audio.addEventListener("error",finish,{once:true});
    audio.play().catch(finish);
  }
  function renderLogin() { syncTrackedExercise();
    document.body.classList.remove("site-authenticated");
    window.JacobStudentView?.bind(null);
    leaveMarleyAddition(); leavePlusPenalhus(); leaveTenFriends(); leaveFractionLesson(); jacobFrontend=false;
    leaveFoodtruck();
    const registrationEnabled = backend?.selfRegistrationEnabled === true;
    const signup = registrationEnabled && state.view === "signup";
    app.innerHTML = `
      <div class="login-wrap login-cinematic">
        <section class="login-intro login-illustrated-intro" aria-label="Velkommen til Jacobmatematik">
          <h1 class="sr-only">Jacobmatematik – Byg matematikfærdigheder på et stærkt fundament!</h1>
          <div class="login-scene">
            <img class="login-scene-image" src="assets/figurer/jacobmatematik-cinematic-world-v1.webp" width="1448" height="1086" alt="Jacobmatematik i gyldent aftenlys med matematiktårnet, skolen og skovklædte bjerge. Kaptajn Kvadratrod, Divisions-Dennis, Luigi og Erling sidder på tårnet. Øbbe Øvdig laver armbøjninger, Gunnar Giderik dovner under et træ, og bag skolen lurer Eksamens-Else med sin røde kuglepen." fetchpriority="high" decoding="async">
            <a id="fps-trial-entry" class="login-scene-fps" href="fps.html?trial=1" aria-label="Prøv Erling FPS uden login"><span class="sr-only">Erling FPS – Regn. Tjen blyanter. Overlev skolen. Spil nu.</span></a>
            <button type="button" class="login-scene-hotspot scene-captain" data-kaptajn-audio aria-label="Hør Kaptajn Kvadratrod" title="Hør Kaptajn Kvadratrod"></button>
            <button type="button" class="login-scene-hotspot scene-dennis character-card dennis" aria-label="Hør Divisions-Dennis" title="Hør Divisions-Dennis"></button>
            <button type="button" class="login-scene-hotspot scene-luigi" data-luigi-audio aria-label="Hør Luigi Lækkermat" title="Hør Luigi Lækkermat"></button>
            <button type="button" class="login-scene-hotspot scene-erling" data-erling-audio aria-label="Hør Erling Ærgerlig" title="Hør Erling Ærgerlig"></button>
            <div data-obbe-card>
              <button type="button" class="login-scene-hotspot scene-obbe" data-obbe-shout aria-label="Hør et tilråb fra Øbbe Øvdig" title="Hør Øbbe Øvdig"></button>
              <span class="sr-only" data-obbe-bubble role="status"></span>
              <button type="button" data-obbe-mute hidden aria-label="Lyd fra Øbbe Øvdig"></button>
            </div>
          </div>
        </section>
        <section class="login-panel">
          <div class="login-poster-note" aria-hidden="true">MATEMATIK<br>GØR DIG<br>STÆRKERE</div>
          <form class="login-card" id="${signup ? "signup-form" : "login-form"}">
            <div class="login-brand"><span class="brand-mark" aria-hidden="true">∑</span><span>jacobmatematik</span></div>
            <h2>${signup ? "Opret bruger" : "Godt at se dig"}</h2>
            <p>${signup ? "Vælg et brugernavn og en adgangskode. Dine resultater gemmes kun i denne browser på denne enhed." : "Log ind som elev eller lærer for at fortsætte."}</p>
            <div class="field login-username-field"><label for="username">Brugernavn</label><input id="username" name="username" maxlength="40" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="fx alma7" required></div>
            <div class="field login-password-field"><label for="password">Adgangskode</label><input id="password" name="password" type="password" ${signup ? 'minlength="6" maxlength="72"' : ""} autocomplete="${signup ? "new-password" : "current-password"}" placeholder="${signup ? "Mindst 6 tegn" : "Din adgangskode"}" required></div>
            ${signup ? '<small>Din konto gemmes til login. Dine resultater sendes ikke til læreren eller vores server. De følger ikke med til andre enheder.</small>' : ""}
            <p id="login-error" class="error" role="alert"></p>
            ${signup ? '<label class="local-consent"><input type="checkbox" name="localConsent" required><span>Jeg giver samtykke til, at mine resultater gemmes lokalt på denne enhed. Jeg kan slette dem med “Slet data” under tårnet.</span></label>' : ""}
            <button class="btn full" type="submit">${signup ? "Opret bruger" : 'Log ind <span aria-hidden="true">→</span>'}</button>
            <div class="login-divider"><span>eller</span></div>
            ${registrationEnabled ? `<button class="btn secondary full" type="button" data-action="${signup ? "show-login" : "show-signup"}">${signup ? "Tilbage til login" : "Opret bruger"}</button>` : ""}
            ${signup ? "" : `<button class="btn guest-login full" type="button" data-action="guest-login">Gæst</button><small class="guest-login-note">Ingen resultater gemmes.</small>`}
            <button type="button" class="btn secondary full" data-install-app>Installer som app</button>
            <p class="login-card-quote">SMÅ<br>FREMSKRIDT<br>STORE DRØMME</p>
          </form>
          <div class="login-poster-tagline" aria-hidden="true">BEDRE<br>MATEMATIK<br>EN LYSERE<br>FREMTID</div>
          <nav class="login-footer" aria-label="Information"><a href="privatliv.html">Cookies og privatliv</a></nav>
        </section>
      </div>`;
    if (window.matchMedia("(min-width: 901px) and (pointer: fine)").matches) document.getElementById("username").focus();
    // Login extras: FPS trial card + Dennis speech — not needed for first paint.
    window.JacobModules?.load("fps-trial-entry").catch(err => console.error(err));
    window.JacobModules?.load("dennis-audio").catch(err => console.error(err));
  }
  // Presentation marks only. Same stroke language, one fixed box, so a long title cannot wrap the sign.
  const MATH_TOWER_GLYPHS = {
    negatives:`<svg viewBox="0 0 24 24" focusable="false"><path class="is-fine" d="M2.1 12.15h4.7"/><path class="is-fine" d="M16.8 5.5v13"/><path class="is-fine" d="M16.8 5.5 10.3 13.2h9.6"/></svg>`,
    brackets:`<svg viewBox="0 0 24 24" focusable="false"><path d="M10 4.7C6.4 7.5 6.4 16.5 10 19.3"/><path d="M14 4.7c3.6 2.8 3.6 11.8 0 14.6"/></svg>`,
    division:`<svg viewBox="0 0 24 24" focusable="false"><circle class="is-dot" cx="12" cy="6.15" r="1.55"/><path d="M4.8 12h14.4"/><circle class="is-dot" cx="12" cy="17.85" r="1.55"/></svg>`,
    times:`<svg viewBox="0 0 24 24" focusable="false"><path d="M6.15 6.15 17.85 17.85M17.85 6.15 6.15 17.85"/></svg>`,
    minus:`<svg viewBox="0 0 24 24" focusable="false"><path d="M4.8 12h14.4"/></svg>`,
    friends:`<svg viewBox="0 0 24 24" focusable="false"><path class="is-fine" d="M8.7 8.15 7.15 9.7"/><path class="is-fine" d="M8.7 8.15v8.3"/><ellipse class="is-fine" cx="15.35" cy="12.3" rx="3.35" ry="4.45"/></svg>`,
    plus:`<svg viewBox="0 0 24 24" focusable="false"><path d="M4.8 12h14.4M12 4.8v14.4"/></svg>`,
    counting:`<svg viewBox="0 0 24 24" focusable="false"><path class="is-fine" d="M4.55 9.15 3.15 10.5M4.55 9.15v7.15"/><path class="is-fine" d="M7.55 10.55c0-1.85 5.15-2.05 5.15.15 0 2.15-4.85 1.85-5.2 5.15h5.45"/><path class="is-fine" d="M15.15 9.05c0-1.15 4.7-1.25 4.7 1.15 0 1.55-2.55 1.55-2.55 1.7 0 .2 2.75.05 2.75 2.2 0 2.05-4.85 2.05-4.85.75"/></svg>`,
  };
  const MATH_TOWER_LEVELS = [
    { label:"Negative tal", glyph:"negatives", topics:["negatives"] },
    { label:"Regnehierarki", glyph:"brackets", topics:["pemdas"] },
    { label:"Division", glyph:"division", topics:["divisionLollipops", "divisionDrill"] },
    { label:"Gange", glyph:"times", topics:["multiplication", "tableDrill"] },
    { label:"Minus", glyph:"minus", topics:["subtractionDrill", "subtractionBorrowing"] },
    { label:"10’er-venner", glyph:"friends", topics:["tenFriends"] },
    { label:"Plus", glyph:"plus", topics:["addition"] },
    { label:"Tælle", glyph:"counting", topics:["numbers"] },
  ];
  function mathTowerStage(score) {
    if (score >= 95) return { key:"granite", name:"Granit" };
    if (score >= 60) return { key:"timber", name:"Bindingsværk" };
    if (score >= 30) return { key:"wood", name:"Træ" };
    return { key:"frame", name:"Rammeværk" };
  }
  function mathTowerScore(user, topics) {
    // Match the existing topic scores; unpractised associated topics count as zero.
    return topics.reduce((sum, topic) => sum + getStats(user, topic).accuracy * 100, 0) / topics.length;
  }
  function mathTowerBestHeatmap(user) {
    // Keep one real session, never combine cells from different heatmaps.
    // Sessions are newest first, so the most recent wins a tie.
    return tableDrillSessions(user).reduce((best, session) => {
      const bricks = Object.values(session.attempts).filter(matrixDrillIsGreen).length;
      return !best.session || bricks > best.bricks ? { session, bricks } : best;
    }, { session:null, bricks:0 });
  }
  function mathTowerBestDivisionHeatmap(user) {
    return divisionDrillSessions(user).reduce((best, session) => {
      const bricks = Object.values(session.attempts).filter(matrixDrillIsGreen).length;
      return !best.session || bricks > best.bricks ? { session, bricks } : best;
    }, { session:null, bricks:0 });
  }
  function mathTowerNumberStones(user) {
    const grouped = numberValueStats(user);
    const stones = Array.from({length:11}, (_, number) => ({ number, ...numberMastery(grouped.get(String(number)) || []) }));
    return { stones, built:stones.filter(stone => stone.stage !== "none").length };
  }
  function mathTowerAdditionBricks(user) {
    const grouped = additionPairStats(user);
    const bricks = Array.from({length:10}, (_, left) => Array.from({length:10}, (_, right) => ({ left, right, learned:drillMastery(grouped.get(`${left}-${right}`) || []).learned })));
    return { bricks, built:bricks.flat().filter(brick => brick.learned).length };
  }
  function mathTowerSubtractionStones(user) {
    const grouped=subtractionDrillPairStats(user);
    const singleFacts=SUBTRACTION_DRILL_SINGLE_FACTS;
    const groups=[
      { label:"0–9", facts:singleFacts, keyFn:fact => `${fact.minuend}-${fact.subtrahend}` },
      { label:"Ét-mønstre", facts:SUBTRACTION_DRILL_ONES_PATTERNS, keyFn:pattern => `ones:${pattern.ones}-${pattern.subtrahend}` },
    ];
    const stones=groups.map(group => ({
      ...group,
      learned:group.facts.every(fact => drillMastery(grouped.get(group.keyFn(fact)) || []).learned),
      learnedFacts:group.facts.filter(fact => drillMastery(grouped.get(group.keyFn(fact)) || []).learned).length,
    }));
    return { stones, built:stones.filter(stone => stone.learned).length, learnedFacts:stones.reduce((sum, stone) => sum + stone.learnedFacts, 0) };
  }
  function mathTowerFloorArt(stage, index, heatmap = null, numberStones = null, additionBricks = null, subtractionStones = null) {
    const outline = 'stroke="#5b5144" stroke-width="2"';
    const holeFill="none";
    const holeBackdrop = `url(#math-tower-hole-${index})`;
    let art = '';
    if (heatmap) {
      // Same row/column order as the 9 × 9 heatmap, stretched across the floor.
      const width = 276 / TABLE_DRILL_VALUES.length, height = 120 / TABLE_DRILL_VALUES.length;
      art = `<rect x="12" y="2" width="276" height="120" fill="${holeBackdrop}"/>`;
      TABLE_DRILL_VALUES.forEach((row, r) => TABLE_DRILL_VALUES.forEach((column, c) => {
        const brick = matrixDrillIsGreen(heatmap.session?.attempts[`${row}-${column}`]);
        const x = 12 + c * width, y = 2 + r * height;
        const granite = ['#aeb7ba','#939fa4','#c0c7c8'][(r+c)%3];
        art += `<g class="math-tower-${brick ? "brick" : "hole"}" data-cell="${row}-${column}"><rect x="${x+0.8}" y="${y+0.8}" width="${width-1.6}" height="${height-1.6}" rx=".7" fill="${brick ? granite : holeFill}"/>${brick ? `<path d="M${x+2} ${y+height-2}H${x+width-2}V${y+2}" fill="none" stroke="#59666b" stroke-width="1.15"/><path d="M${x+2} ${y+2}H${x+width-2}" stroke="#e3e8e6" stroke-opacity=".7" stroke-width=".8"/><circle cx="${x+5+(r%3)*3}" cy="${y+5+(c%2)*3}" r=".8" fill="#657176"/><circle cx="${x+width-6}" cy="${y+height-5}" r=".7" fill="#dce1df" opacity=".55"/>` : ''}</g>`;
      }));
    } else if (additionBricks) {
      // All ordered one-digit additions: 0+0 through 9+9.
      const width=27.6, height=12;
      art = `<rect x="12" y="2" width="276" height="120" fill="${holeBackdrop}"/>`;
      additionBricks.bricks.forEach((row, r) => row.forEach((brick, c) => {
        const x=12+c*width, y=2+r*height, granite=['#aeb7ba','#939fa4','#c0c7c8'][(r+c)%3];
        art += `<g class="math-tower-addition-${brick.learned ? "brick" : "hole"}" data-pair="${brick.left}+${brick.right}"><rect x="${x+.8}" y="${y+.8}" width="${width-1.6}" height="${height-1.6}" rx=".7" fill="${brick.learned ? granite : holeFill}"/>${brick.learned ? `<path d="M${x+2} ${y+height-2}H${x+width-2}V${y+2}" fill="none" stroke="#59666b" stroke-width="1.1"/><path d="M${x+2} ${y+2}H${x+width-2}" stroke="#e3e8e6" stroke-opacity=".7" stroke-width=".8"/><circle cx="${x+5+(r%3)*2}" cy="${y+5+(c%2)*2}" r=".7" fill="#657176"/>` : ''}</g>`;
      }));
    } else if (subtractionStones) {
      // One stone for single-digit subtraction and one for shared ones patterns.
      const width=276/subtractionStones.stones.length;
      art = `<rect x="12" y="2" width="276" height="120" fill="${holeBackdrop}"/>`;
      subtractionStones.stones.forEach((stone, column) => {
        const x=12+column*width, granite=['#aeb7ba','#939fa4','#c0c7c8'][column%3];
        art += `<g class="math-tower-subtraction-${stone.learned ? "stone" : "hole"}" data-range="${stone.label}"><rect x="${x+.9}" y="2.8" width="${width-1.8}" height="118.4" rx="1" fill="${stone.learned ? granite : holeFill}"/>${stone.learned ? `<path d="M${x+2.2} 118.5H${x+width-2.2}V4.5" fill="none" stroke="#59666b" stroke-width="1.2"/><path d="M${x+2.2} 4.5H${x+width-2.2}" stroke="#e3e8e6" stroke-opacity=".7" stroke-width=".8"/><circle cx="${x+5+(column%3)*2}" cy="${16+(column%5)*12}" r=".9" fill="#657176"/><text x="${x+width/2}" y="67" text-anchor="middle" fill="#3b474d" font-family="Georgia,serif" font-size="8" font-weight="900">${escapeHtml(stone.label)}</text>` : ''}</g>`;
      });
    } else if (numberStones) {
      // One upright foundation stone for each number from 0 to 10.
      const width = 276 / numberStones.stones.length;
      art = `<rect x="12" y="2" width="276" height="120" fill="${holeBackdrop}"/>`;
      numberStones.stones.forEach((stone, column) => {
        const x=12+column*width, granite=['#aeb7ba','#939fa4','#c0c7c8'][column%3], built=stone.stage !== "none";
        art += `<g class="math-tower-number-${built ? "stone" : "hole"}" data-number="${stone.number}"><rect x="${x+.9}" y="2.8" width="${width-1.8}" height="118.4" rx="1" fill="${built ? granite : holeFill}"/>${built ? `<path d="M${x+2.2} 118.5H${x+width-2.2}V4.5" fill="none" stroke="#59666b" stroke-width="1.2"/><path d="M${x+2.2} 4.5H${x+width-2.2}" stroke="#e3e8e6" stroke-opacity=".7" stroke-width=".8"/><circle cx="${x+5+(column%3)*2}" cy="${16+(column%5)*12}" r=".9" fill="#657176"/><circle cx="${x+width-5}" cy="${102-(column%4)*11}" r=".7" fill="#dce1df" opacity=".55"/><text x="${x+width/2}" y="67" text-anchor="middle" fill="#3b474d" font-family="Georgia,serif" font-size="${stone.number===10 ? 10 : 13}" font-weight="900">${stone.number}</text>` : ''}</g>`;
      });
    } else if (stage === "frame") {
      art = `<rect x="15" y="5" width="270" height="114" fill="none" stroke="#88775e" stroke-width="6"/><path d="M18 8L282 116M282 8L18 116" stroke="#a28e70" stroke-width="4"/><path d="M18 8H282M18 116H282" stroke="#c9b791" stroke-width="2"/>`;
    } else if (stage === "wood") {
      art = `<rect x="12" y="2" width="276" height="120" fill="#bb8549" ${outline}/>`;
      for (let row=0; row<6; row++) {
        const y=3+row*20;
        art += `<path d="M13 ${y}H287" stroke="#704b2c" stroke-width="2"/><path d="M22 ${y+9}Q75 ${y+4} 115 ${y+10}T278 ${y+9}" fill="none" stroke="#dda76b" stroke-width="2"/>`;
      }
    } else if (stage === "timber") {
      art = `<rect x="12" y="2" width="276" height="120" fill="#e8dbc0" ${outline}/><path d="M16 6H284V118H16ZM16 6L150 118L284 6M150 6V118" fill="none" stroke="#755035" stroke-width="8"/>`;
    } else {
      art = `<rect x="12" y="2" width="276" height="120" fill="#535e65"/>`;
      for (let row=0; row<5; row++) {
        for (let col=0; col<5; col++) {
          const x=12+col*69-(row%2)*34.5, y=2+row*24;
          const left=Math.max(12,x), right=Math.min(288,x+69);
          if(right<=left) continue;
          art += `<rect x="${left+1}" y="${y+1}" width="${right-left-2}" height="22" rx="2" fill="${['#aeb5b6','#939da1','#bdc2c0'][(row+col+index)%3]}"/><path d="M${left+3} ${y+4}H${right-3}" stroke="#dce0db" stroke-opacity=".55"/>`;
        }
      }
    }
    const gradient = `<defs><linearGradient id="math-tower-hole-${index}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#202d4f"/><stop offset=".52" stop-color="#37355f"/><stop offset="1" stop-color="#212b49"/></linearGradient></defs>`;
    return `<svg class="math-tower-floor-art" viewBox="0 0 300 124" preserveAspectRatio="none" aria-hidden="true" focusable="false">${gradient}${art}</svg>`;
  }
  // The Quest (beta): kun Jacobs profiler – samme to id'er som Vinkler-betaen. Andre elever, lærere og gæster ser intet.
  const QUEST_PROFILE_IDS = new Set(["c8b8e1c4-3264-40e9-a43d-0eb6214a0183", "3af639de-b0e0-496a-a5b7-b732e49d1fa7"]);
  const canSeeQuest = user => Boolean(user?.id && QUEST_PROFILE_IDS.has(user.id) && user.role !== "guest");
  function questFloors(user, availableTopics) {
    // Nedefra, samme tal som tårnet viser. Kun Tælle → Gange giver bælter nu (hvidt → blåt); quest.js ignorerer resten.
    return MATH_TOWER_LEVELS.slice().reverse().map(level => {
      const p = mathTowerFloorProgress(user, level);
      const units = p.heatmap ? { built:p.heatmap.bricks, total:TABLE_DRILL_VALUES.length ** 2, kind:"bricks" }
        : p.numberStones ? { built:p.numberStones.built, total:p.numberStones.stones.length, kind:"stones" }
        : p.additionBricks ? { built:p.additionBricks.built, total:100, kind:"bricks" }
        : p.subtractionStones ? { built:p.subtractionStones.built, total:p.subtractionStones.stones.length, kind:"stones" }
        : null;
      const topic = level.topics.find(key => availableTopics.includes(key));
      return { label:level.label, score:p.score, units, practice:topic ? (topic === "tenFriends" ? { action:"ten-friends" } : { topic }) : null };
    });
  }
  function mountQuest(availableTopics) {
    const slot = document.getElementById("quest-root");
    const user = state.user;
    if (!slot || !canSeeQuest(user)) return;
    window.JacobModules?.load("quest")
      .then(() => { if (state.user === user && slot.isConnected) window.JacobQuest?.mount(slot, { userId:user.id, floors:questFloors(user, availableTopics) }); })
      .catch(error => console.error(error));
  }
  // One floor's progress. Shared by the tower and The Quest (belts follow the same numbers).
  function mathTowerFloorProgress(user, level) {
    const heatmap = level.topics.includes("tableDrill")
      ? mathTowerBestHeatmap(user)
      : level.topics.includes("divisionDrill")
      ? mathTowerBestDivisionHeatmap(user)
      : null;
    const numberStones = level.topics.includes("numbers") ? mathTowerNumberStones(user) : null;
    const additionBricks = level.topics.includes("addition") ? mathTowerAdditionBricks(user) : null;
    const subtractionStones = level.topics.includes("subtractionDrill") ? mathTowerSubtractionStones(user) : null;
    const score = heatmap ? heatmap.bricks / (TABLE_DRILL_VALUES.length ** 2) * 100 : numberStones ? numberStones.built / numberStones.stones.length * 100 : additionBricks ? additionBricks.built : subtractionStones ? subtractionStones.built / subtractionStones.stones.length * 100 : mathTowerScore(user, level.topics);
    const stage = heatmap ? { key:"heatmap", name:`${heatmap.bricks}/81 mursten` } : numberStones ? { key:"number-stones", name:`${numberStones.built}/11 granit` } : additionBricks ? { key:"addition-bricks", name:`${additionBricks.built}/100 mursten` } : subtractionStones ? { key:"subtraction-stones", name:`${subtractionStones.built}/${subtractionStones.stones.length} granit` } : mathTowerStage(score);
    return { heatmap, numberStones, additionBricks, subtractionStones, score, stage };
  }
  function renderMathTower(availableTopics) {
    return `<aside class="math-tower" aria-labelledby="math-tower-title">
      ${canSeeQuest(state.user) ? `<section id="quest-root" class="quest-slot" data-i18n-skip aria-label="The Quest"></section>` : ""}
      <span class="eyebrow">Byg din viden</span>
      <h2 id="math-tower-title">Matematiktårnet</h2>
      <p>Stærke grundfærdigheder.<br>Et stærkere tårn.</p>
      <nav class="math-tower-building" aria-label="Matematiktårnets etager – Tælle er fundamentet">
        <div class="math-tower-crown" aria-hidden="true"><svg viewBox="0 0 300 48"><path d="M12 46V9H53V26H89V9H127V26H166V9H205V26H242V9H288V46Z" fill="#79858b" stroke="#343a40" stroke-width="3"/><path d="M19 40H278" stroke="#bac1c1" stroke-width="3"/></svg></div>
        ${MATH_TOWER_LEVELS.map((level, index) => {
          const { heatmap, numberStones, additionBricks, subtractionStones, score, stage } = mathTowerFloorProgress(state.user, level);
          const topic = level.topics.find(key => availableTopics.includes(key));
          const percentage = Math.floor(score + 1e-9);
          const description = `${level.label}: ${percentage} %, ${stage.name}. ${level.topics.map(key => TOPICS[key].name).join(" og ")}.`;
          return `<button type="button" class="math-tower-level tower-${stage.key}" style="--floor:${index}" ${topic ? topic==='tenFriends' ? 'data-action="ten-friends"' : `data-topic="${topic}"` : "disabled"} aria-label="${description}${topic ? " Klik for at øve." : " Log ind for at øve."}" title="${description}">
            ${mathTowerFloorArt(stage.key, index, heatmap, numberStones, additionBricks, subtractionStones)}
            <span class="math-tower-plaque"><span class="math-tower-symbol" aria-hidden="true">${MATH_TOWER_GLYPHS[level.glyph]}</span><span class="math-tower-name">${level.label}<small>${stage.name}</small></span><span class="math-tower-score">${percentage}<small>%</small></span></span>
          </button>`;
        }).join("")}
      </nav>
      <div class="math-tower-foundation">Et solidt fundament</div>
      <div class="math-tower-legend" aria-label="Tårnets byggestadier"><span><i class="legend-frame"></i>0 % · Rammeværk</span><span><i class="legend-wood"></i>30 % · Træ</span><span><i class="legend-timber"></i>60 % · Bindingsværk</span><span><i class="legend-granite"></i>95 % · Granit</span></div>
      <details class="math-tower-help"><summary>Hvordan bygges tårnet?</summary><p>Vælg en etage for at øve. Gange-etagen viser dit bedste Gange-drill-heatmap, og Division-etagen viser dit bedste Division-drill-heatmap: sessionen med flest grønne felter (korrekt på højst 4 sekunder). Ved lighed bruges den nyeste session. Hvert grønt felt bliver en granitmursten, og alle andre felter er sorte huller. Plus-etagen har alle 100 ordnede étcifrede pluspar, så 5 + 9 og 9 + 5 er hver sin mursten. Minus-etagen har to lodrette sten: étcifrede minusstykker og ét-mønstre for tocifrede tal — fordi fx X5 − 7 virker ens uanset om det er 15, 25 eller 65. Tælle-etagen har én lodret sten for hvert tal fra 0 til 10. Sten og mursten bliver granit, når opgaven er lært.</p><p>På de øvrige etager følger materialet din score: andelen af rigtige blandt dine seneste 20 svar i hvert tilknyttet modul. Har etagen flere moduler, bruges gennemsnittet; moduler uden svar tæller som 0 %. Scoren kan både stige og falde.</p></details>
      ${isLocalStudent() ? `<section class="local-data-panel" aria-label="Dine lokale data"><strong>Gemmes kun på denne enhed</strong><p>Dine resultater og din highscore er private og gemmes i denne browser.</p><button class="btn danger full" type="button" data-action="delete-local-results">Slet data</button><p id="local-data-status" role="status"></p></section>` : ""}
    </aside>`;
  }
  function leaderboardMedal(rank) {
    return rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`;
  }
  function exerciseLeaderboardLink(topic) {
    const canShow=!isGuest() && !isLocalStudent() && TOPICS[topic] && ["student","teacher"].includes(state.user?.role);
    if (!canShow) return "";
    return `<button type="button" class="btn secondary exercise-leaderboard-link" data-action="exercise-leaderboard" data-leaderboard-topic="${escapeHtml(topic)}">🏆 Leaderboard</button>`;
  }
  function closeExerciseLeaderboard() {
    document.getElementById("exercise-leaderboard-dialog")?.remove();
  }
  async function openExerciseLeaderboard(topic) {
    if (!TOPICS[topic] || isLocalStudent()) return;
    if (!usingCentralDatabase) {
      closeExerciseLeaderboard();
      document.body.insertAdjacentHTML("beforeend", `<div class="leaderboard-dialog-backdrop" id="exercise-leaderboard-dialog"><section class="leaderboard-dialog exercise-leaderboard-dialog" role="dialog" aria-modal="true"><button type="button" class="exercise-leaderboard-close" data-action="close-exercise-leaderboard" aria-label="Luk leaderboard">×</button><div class="leaderboard-dialog-medal">🏆</div><h2>Leaderboard</h2><p>Leaderboardet kræver forbindelse til databasen.</p></section></div>`);
      return;
    }
    const teacherPreview=state.user?.role === "teacher" && jacobFrontend && !isStudentView();
    const studentView=state.user?.role === "student" || isStudentView();
    if (!teacherPreview && !studentView) return;
    closeExerciseLeaderboard();
    const title=TOPICS[topic].name;
    const previewClassId=teacherPreview ? (state.activeClassId && state.activeClassId !== UNASSIGNED_CLASS_ID ? state.activeClassId : db.classes?.[0]?.id) : null;
    const previewClassName=teacherPreview ? db.classes?.find(item => item.id === previewClassId)?.name : "";
    document.body.insertAdjacentHTML("beforeend", `<div class="leaderboard-dialog-backdrop" id="exercise-leaderboard-dialog"><section class="leaderboard-dialog exercise-leaderboard-dialog" role="dialog" aria-modal="true" aria-labelledby="exercise-leaderboard-title"><button type="button" class="exercise-leaderboard-close" data-action="close-exercise-leaderboard" aria-label="Luk leaderboard">×</button><div class="leaderboard-dialog-medal">🏆</div><span class="eyebrow">${teacherPreview && previewClassName ? escapeHtml(previewClassName) : "Klassen"}</span><h2 id="exercise-leaderboard-title">${escapeHtml(title)}</h2><p class="exercise-leaderboard-intro">Flest korrekte svar i denne øvelse.</p><ol class="leaderboard-list exercise-leaderboard-list"><li class="leaderboard-empty">Henter…</li></ol><small>Kun elever, der har sagt ja til leaderboardet, vises med navn.</small></section></div>`);
    try {
      if (teacherPreview && !previewClassId) throw new Error("Ingen klasse valgt.");
      const rows=teacherPreview
        ? await backend.getTeacherPracticeTopicLeaderboard(topic,previewClassId)
        : await backend.getPracticeTopicLeaderboard(topic);
      const list=document.querySelector("#exercise-leaderboard-dialog .exercise-leaderboard-list");
      if (!list) return;
      list.innerHTML=rows.length
        ? rows.map(row => `<li class="${row.isMe ? "is-me" : ""}"><span class="leaderboard-rank">${leaderboardMedal(row.rank)}</span><strong>${escapeHtml(row.name)}</strong><span>${row.score} rigtige</span></li>`).join("")
        : `<li class="leaderboard-empty">Ingen resultater på leaderboardet endnu.</li>`;
    } catch (error) {
      console.error("Øvelsens leaderboard kunne ikke hentes",error);
      const list=document.querySelector("#exercise-leaderboard-dialog .exercise-leaderboard-list");
      if (list) list.innerHTML=`<li class="leaderboard-empty">Leaderboardet kunne ikke hentes lige nu.</li>`;
    }
  }
  function renderPracticeLeaderboardCard() {
    if (!usingCentralDatabase || isGuest() || isLocalStudent() || state.user?.role !== "student") return "";
    const status=practiceLeaderboard.status;
    const rows=practiceLeaderboard.rows;
    const meRow=rows.find(row => row.isMe);
    const statusCopy=!status
      ? practiceLeaderboard.loading
        ? "Henter stillingen…"
        : "Leaderboardet aktiveres, når du er placeret i en klasse."
      : status.optedIn
      ? meRow
        ? `Du er nr. ${meRow.rank} · ${status.score} rigtige opgaver`
        : `Du er tilmeldt · ${status.score} rigtige opgaver`
      : status.qualifies
      ? `Du ville lige nu ligge nr. ${status.prospectiveRank} · ${status.score} rigtige`
      : `${status.score} rigtige opgaver · fortsæt træningen for at nå top 10`;
    const emptyCopy=!status && !practiceLeaderboard.loading
      ? "Leaderboardet bliver synligt, når du er placeret i en klasse."
      : "Ingen har skrevet sig på endnu.";
    return `<section class="practice-leaderboard" id="practice-leaderboard" aria-labelledby="practice-leaderboard-title">
      <div class="practice-leaderboard-head"><div><span class="eyebrow">Klassen</span><h2 id="practice-leaderboard-title">Leaderboard</h2><p>Flest korrekte opgaver. Kun elever, der selv har sagt ja, vises med navn.</p></div><strong class="leaderboard-my-status">${escapeHtml(statusCopy)}</strong></div>
      <ol class="leaderboard-list">${practiceLeaderboard.loading && !status && !rows.length ? `<li class="leaderboard-empty">Henter…</li>` : rows.length ? rows.map(row => `<li class="${row.isMe ? "is-me" : ""}"><span class="leaderboard-rank">${leaderboardMedal(row.rank)}</span><strong>${escapeHtml(row.name)}</strong><span>${row.score} rigtige</span></li>`).join("") : `<li class="leaderboard-empty">${escapeHtml(emptyCopy)}</li>`}</ol>
      <div class="leaderboard-card-actions">
        ${status?.optedIn ? `<button type="button" class="leaderboard-leave" data-action="leaderboard-leave">Fjern mig fra leaderboardet</button>` : status?.qualifies ? `<button type="button" class="btn" data-action="leaderboard-join" data-rank="${status.prospectiveRank}">Skriv mig på leaderboardet</button>` : ""}
      </div>
    </section>`;
  }
  function closePracticeLeaderboardPrompt() {
    document.getElementById("practice-leaderboard-dialog")?.remove();
    practiceLeaderboard.promptOpen=false;
  }
  function showPracticeLeaderboardPrompt(status) {
    if (practiceLeaderboard.promptOpen || !status?.shouldPrompt || state.user?.role !== "student") return;
    practiceLeaderboard.promptOpen=true;
    const rank=Math.max(1,Number(status.prospectiveRank) || 1);
    document.body.insertAdjacentHTML("beforeend", `<div class="leaderboard-dialog-backdrop" id="practice-leaderboard-dialog"><section class="leaderboard-dialog" role="dialog" aria-modal="true" aria-labelledby="leaderboard-dialog-title"><div class="leaderboard-dialog-medal">${leaderboardMedal(rank)}</div><h2 id="leaderboard-dialog-title">Flot arbejde!</h2><p>Du har kvalificeret dig til en <strong>${rank}. plads</strong> på leaderboardet!</p><p>Skal jeg skrive dig på?</p><div class="leaderboard-dialog-actions"><button type="button" class="btn" data-action="leaderboard-join" data-rank="${rank}">Ja, skriv mig på</button><button type="button" class="btn secondary" data-action="leaderboard-decline" data-rank="${rank}">Nej tak</button></div><small>Dit navn bliver kun vist for din egen klasse, hvis du siger ja.</small></section></div>`);
    document.querySelector('[data-action="leaderboard-join"]')?.focus();
  }
  async function refreshPracticeLeaderboard({ prompt=false } = {}) {
    if (!usingCentralDatabase || isGuest() || isLocalStudent() || state.user?.role !== "student" || !backend?.getPracticeLeaderboard) return;
    const userId=state.user.id;
    const request=++practiceLeaderboard.request;
    practiceLeaderboard.loading=true;
    try {
      const [rows,status]=await Promise.all([
        backend.getPracticeLeaderboard(),
        backend.getMyPracticeLeaderboardStatus(),
      ]);
      if (request !== practiceLeaderboard.request || state.user?.id !== userId) return;
      practiceLeaderboard.rows=rows;
      practiceLeaderboard.status=status;
      practiceLeaderboard.loading=false;
      const card=document.getElementById("practice-leaderboard");
      if (card) card.outerHTML=renderPracticeLeaderboardCard();
      if (prompt && status?.shouldPrompt) showPracticeLeaderboardPrompt(status);
    } catch (error) {
      console.error("Leaderboard kunne ikke hentes",error);
      const card=document.getElementById("practice-leaderboard");
      if (card) card.querySelector(".leaderboard-my-status").textContent="Leaderboardet kunne ikke hentes lige nu.";
    } finally {
      if (request === practiceLeaderboard.request) practiceLeaderboard.loading=false;
    }
  }

  function negativeNumberLineBanner() {
    const ticks = ["−3", "−2", "−1", "0", "+1", "+2", "+3"];
    return `<button type="button" class="topic-card negative-banner" data-topic="negatives">
      <span class="nb-copy">
        <span class="nb-topic" data-i18n-key="negative_banner_topic">Negative tal / Minus-tal</span>
        <strong class="nb-title" data-i18n-key="negative_banner_title">Så let er det!</strong>
        <span class="nb-cta"><span data-i18n-key="negative_banner_open">Prøv tallinjen</span> <span aria-hidden="true">↗</span></span>
      </span>
      <span class="nb-graph" aria-hidden="true">
        <span class="nb-scale">
          <span class="nb-arc"></span><span class="nb-hand"></span><span class="nb-pin"></span>
          ${ticks.map(tick => `<span class="nb-tick"><span>${tick}</span></span>`).join("")}
        </span>
      </span>
    </button>`;
  }
  function renderTopicTower(availableTopics) {
    // Visual order runs from advanced topics at the top down to the foundation.
    const levels = [
      ["distributive"],
      ["basics"],
      ["negatives"],
      ["pemdas"],
      ["divisionDrill", "divisionLollipops"],
      ["multiplicationColumn"],
      ["tableDrill", "multiplication"],
      ["subtractionDrill", "subtractionBorrowing"],
      ["tenFriends"],
      ["addition", "additionColumn"],
      ["marleyAddition", "plusPenalhus"],
      ["numbers"],
    ];
    const card = key => {
      const topic = TOPICS[key];
      if (key === "negatives") return negativeNumberLineBanner();
      if (key === "clock") return clockCard();
      if (key === "tenFriends") return tenFriendsCard();
      if (key === "marleyAddition") return marleyAdditionCard();
      if (key === "plusPenalhus") return plusPenalhusCard();
      if (key === "numbers") return `<button type="button" class="topic-card numbers-banner" data-topic="numbers"><span class="numbers-banner-copy"><span class="topic-icon">${topic.icon}</span><strong>${topic.name}</strong><small>${topic.description}</small></span><span class="numbers-banner-art" aria-hidden="true"><img src="assets/figurer/tallene-talvenner.webp" width="2172" height="724" alt="" loading="lazy" decoding="async"></span></button>`;
      return `<button type="button" class="topic-card" data-topic="${key}"><span class="topic-icon">${topic.icon}</span><strong>${topic.name}</strong><small>${topic.description}</small></button>`;
    };
    const fractionCard = fractionPilotCard();
    const towerTopics = new Set(levels.flat());
    const otherTopics = availableTopics.filter(key => !towerTopics.has(key));
    const extraCards = otherTopics.map(card).join("") + skakCard() + anglesCard() + incomingCard() + runnerCard() + (isGuest() ? "" : `<button type="button" class="topic-card mixed" data-topic="mixed"><span class="topic-icon">∞</span><strong>Blandet træning</strong><small>Systemet vælger smart for dig</small></button>`);
    return `<section class="topic-tower" aria-label="Byg din matematik nedefra">
      <p class="topic-tower-intro"><span aria-hidden="true">↑</span> Byg videre på det, du kan. Start med Tallene nederst.</p>
      ${fractionCard ? `<div class="topic-tower-row">${fractionCard}</div>` : ""}
      ${levels.map(level => {
        const visible = level.filter(key => availableTopics.includes(key));
        return visible.length ? `<div class="topic-tower-row${visible.length === 2 ? " topic-tower-pair" : ""}">${visible.map(card).join("")}</div>` : "";
      }).join("")}
      <p class="topic-tower-base"><span aria-hidden="true">▰</span> Grundforståelse · dit fundament</p>
    </section>${extraCards ? `<h2 class="section-label">Andre genveje</h2><section class="topic-tower-extras" aria-label="Andre genveje">${extraCards}</section>` : ""}`;
  }
  // Deep link from the static landing pages, e.g. /?start=tableDrill. Whitelisted; used once, after login or guest start.
  const DEEP_LINK_STARTS = { tableDrill:'[data-topic="tableDrill"]', multiplication:'[data-topic="multiplication"]', pemdas:'[data-topic="pemdas"]', addition:'[data-topic="addition"]', fractions:'[data-action="learn-fractions"]', angles:'[data-action="angles"]', incoming:'[data-action="incoming"]', runner:'[data-action="fraction-runner"]' };
  let pendingDeepLink = (() => { try { const key = new URLSearchParams(location.search).get("start"); return Object.hasOwn(DEEP_LINK_STARTS, key) ? key : null; } catch (_) { return null; } })();
  function consumeDeepLink() {
    if (!pendingDeepLink || !state.user) return;
    // Game shortcuts live on the practice home. Teachers land on the class dashboard, so switch first.
    if (state.view === "teacher") {
      jacobFrontend = true;
      state.view = "student";
      render();
      return;
    }
    const selector = DEEP_LINK_STARTS[pendingDeepLink]; pendingDeepLink = null;
    try { const url = new URL(location.href); url.searchParams.delete("start"); history.replaceState(history.state, "", url.pathname + url.search + url.hash); } catch (_) { /* Keep going without URL cleanup. */ }
    document.querySelector(`#app ${selector}`)?.click();
  }
  function homeGameLinks() {
    if (isGuest() || !state.user) return "";
    const ninjaBanner = canLearnAngles() ? `<button type="button" class="home-game-banner ninja-banner" data-action="angles" data-angles-start="ninja">
      <span class="home-game-banner-copy ninja-copy">
        <span class="ninja-name" data-i18n-key="ui_villy_the_angle_ninja">Villy Vinkelninja</span>
        <span class="ninja-pitch" data-i18n-key="ninja_banner_pitch">Snit melonen i 45°!</span>
        <span class="home-game-banner-cta" data-i18n-key="ninja_banner_play">Spil nu →</span>
      </span>
      <span class="home-game-banner-scene ninja-dojo" aria-hidden="true">
        <span class="ninja-melon"><i></i><i></i></span>
        <img class="ninja-villy" src="assets/figurer/villy-vinkelninja-banner.webp" width="360" height="315" alt="">
        <span class="ninja-swipe"></span><span class="ninja-hit">45°!</span>
      </span>
    </button>` : "";
    const runnerBanner = canPlayRunner() ? `<a class="home-game-banner runner-banner" href="#runner" data-action="fraction-runner" aria-label="Brøk-løb: Løb med Øbbe og knus brøkreglerne!"><div class="home-game-banner-copy"><h3>Brøk-løb</h3><p>Løb med Øbbe og knus brøkreglerne!</p><span class="home-game-banner-cta">LØB NU ½</span></div><div class="home-game-banner-scene runner-banner-scene" aria-hidden="true"><img class="runner-banner-poster" src="assets/brok-loeb/banner-loop-poster.webp?v=20261128-runner-loop2" alt="" width="400" height="400"><video class="runner-banner-loop" muted playsinline loop preload="none" poster="assets/brok-loeb/banner-loop-poster.webp?v=20261128-runner-loop2" width="400" height="400"><source src="assets/brok-loeb/banner-loop.mp4?v=20261128-runner-loop2" type="video/mp4"></video></div></a>` : "";
    const skakBanner = canSeeSkakBanner() ? `<a class="home-game-banner skak-banner" href="#skak" data-action="skak" aria-label="Skak: Slå brikkerne og regn dig til sejren!"><div class="home-game-banner-copy"><h3>Skak</h3><p>Slå brikkerne og regn dig til sejren!</p><span class="home-game-banner-cta">SPIL NU ♞</span></div><div class="home-game-banner-scene" aria-hidden="true"><img class="skak-banner-penguin" src="assets/figurer/skak/w-p.webp" alt="" width="384" height="512"><img class="skak-banner-poodle" src="assets/figurer/skak/w-b.webp" alt="" width="384" height="512"><img class="skak-banner-hero" src="assets/figurer/skak/w-q.webp" alt="" width="384" height="512"></div></a>` : "";
    const incomingBanner = canPlayIncoming() ? `<a class="home-game-banner incoming-banner" href="#incoming" data-action="incoming" aria-label="Incoming! Kaptajn Kvadratrod præsenterer – et spil om vinkler. Spil nu."><div class="home-game-banner-copy"><span class="incoming-banner-kicker">Kaptajn Kvadratrod præsenterer</span><h3>INCOMING!</h3><p>Et spil om vinkler</p><span class="home-game-banner-cta">Spil nu →</span></div><div class="home-game-banner-scene" aria-hidden="true"><span class="incoming-banner-stars"></span><svg class="incoming-banner-radar" viewBox="0 0 200 200" focusable="false"><circle cx="100" cy="100" r="93" fill="#0b0920" fill-opacity=".28" stroke="#65e5ff" stroke-width="3.2" opacity="1"/><circle cx="100" cy="100" r="62" fill="none" stroke="#65e5ff" stroke-width="1.2" opacity=".55"/><circle cx="100" cy="100" r="32" fill="none" stroke="#65e5ff" stroke-width="1.2" opacity=".45"/><line x1="100" y1="8" x2="100" y2="192" stroke="#65e5ff" stroke-width=".6" opacity=".32"/><line x1="8" y1="100" x2="192" y2="100" stroke="#65e5ff" stroke-width=".6" opacity=".32"/><line x1="176.0" y1="100.0" x2="190.0" y2="100.0" stroke="#65e5ff" stroke-width="1.5" stroke-linecap="round" opacity="0.95"/><line x1="181.1" y1="78.3" x2="186.9" y2="76.7" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="172.7" y1="58.0" x2="177.9" y2="55.0" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="159.4" y1="40.6" x2="163.6" y2="36.4" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="142.0" y1="27.3" x2="145.0" y2="22.1" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="121.7" y1="18.9" x2="123.3" y2="13.1" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="100.0" y1="24.0" x2="100.0" y2="10.0" stroke="#65e5ff" stroke-width="1.5" stroke-linecap="round" opacity="0.95"/><line x1="78.3" y1="18.9" x2="76.7" y2="13.1" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="58.0" y1="27.3" x2="55.0" y2="22.1" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="40.6" y1="40.6" x2="36.4" y2="36.4" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="27.3" y1="58.0" x2="22.1" y2="55.0" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="18.9" y1="78.3" x2="13.1" y2="76.7" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="24.0" y1="100.0" x2="10.0" y2="100.0" stroke="#65e5ff" stroke-width="1.5" stroke-linecap="round" opacity="0.95"/><line x1="18.9" y1="121.7" x2="13.1" y2="123.3" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="27.3" y1="142.0" x2="22.1" y2="145.0" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="40.6" y1="159.4" x2="36.4" y2="163.6" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="58.0" y1="172.7" x2="55.0" y2="177.9" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="78.3" y1="181.1" x2="76.7" y2="186.9" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="100.0" y1="176.0" x2="100.0" y2="190.0" stroke="#65e5ff" stroke-width="1.5" stroke-linecap="round" opacity="0.95"/><line x1="121.7" y1="181.1" x2="123.3" y2="186.9" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="142.0" y1="172.7" x2="145.0" y2="177.9" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="159.4" y1="159.4" x2="163.6" y2="163.6" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="172.7" y1="142.0" x2="177.9" y2="145.0" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><line x1="181.1" y1="121.7" x2="186.9" y2="123.3" stroke="#65e5ff" stroke-width="0.7" stroke-linecap="round" opacity="0.55"/><text x="188" y="96" text-anchor="middle" fill="#65e5ff" font-size="13" font-weight="800">0°</text><text x="100" y="16" text-anchor="middle" fill="#65e5ff" font-size="13" font-weight="800">90°</text><text x="100" y="196" text-anchor="middle" fill="#65e5ff" font-size="13" font-weight="800">270°</text></svg><span class="incoming-banner-sweep"></span><img class="incoming-banner-captain" src="assets/figurer/kaptajn-kvadratrod.webp" alt="" width="900" height="1350"><img class="incoming-banner-foe incoming-banner-foe-erling" src="assets/figurer/erling-aergerlig.webp" alt="" width="512" height="512"><img class="incoming-banner-foe incoming-banner-foe-else" src="assets/figurer/eksamens-else.webp" alt="" width="512" height="512"><img class="incoming-banner-foe incoming-banner-foe-gunnar" src="assets/figurer/gunnar-gider-ik.webp" alt="" width="512" height="512"></div></a>` : "";
    return `<nav class="home-game-links" aria-label="Matematikspil"><a class="fps-trial-entry home-fps-card" href="fps.html" aria-label="Spil Erling FPS"><div class="fps-trial-entry-copy"><h3>ERLING FPS</h3><p>Regn. Tjen blyanter. Vind over haterne.</p><span class="fps-trial-entry-cta">SPIL NU ✎</span></div><div class="fps-trial-entry-scene fps-banner-scene" aria-hidden="true"><img class="fps-banner-poster" src="assets/erling-fps/banner-loop-poster.webp?v=20261129-erling-loop1" alt="" width="400" height="400"><video class="fps-banner-loop" muted playsinline loop preload="none" poster="assets/erling-fps/banner-loop-poster.webp?v=20261129-erling-loop1" width="400" height="400"><source src="assets/erling-fps/banner-loop.mp4?v=20261129-erling-loop1" type="video/mp4"></video></div></a><a class="foodtruck-card" href="#foodtruck" data-action="foodtruck"><span class="foodtruck-art" aria-hidden="true"><img class="foodtruck-luigi" src="assets/figurer/luigi-laekkermat-cutout.webp" alt="" width="78" height="94"><span class="foodtruck-pizza foodtruck-pizza-a"><svg viewBox="0 0 32 32" focusable="false"><circle cx="16" cy="16" r="15" fill="#c8892c"/><circle cx="16" cy="16" r="12.2" fill="#f2c44d"/><path d="M16 16L16 4M16 16L26.4 22M16 16L5.6 22" stroke="#e0a83a" stroke-width=".8"/><circle cx="11.5" cy="12" r="2" fill="#d44532"/><circle cx="20" cy="11" r="1.7" fill="#d44532"/><circle cx="19.5" cy="19.5" r="2" fill="#d44532"/><circle cx="12" cy="20" r="1.5" fill="#5ea245"/></svg></span><span class="foodtruck-pizza foodtruck-pizza-b"><svg viewBox="0 0 32 32" focusable="false"><circle cx="16" cy="16" r="15" fill="#c8892c"/><circle cx="16" cy="16" r="12.2" fill="#f2c44d"/><path d="M16 16L16 4M16 16L26.4 22M16 16L5.6 22" stroke="#e0a83a" stroke-width=".8"/><circle cx="11.5" cy="12" r="2" fill="#d44532"/><circle cx="20" cy="11" r="1.7" fill="#d44532"/><circle cx="19.5" cy="19.5" r="2" fill="#d44532"/><circle cx="12" cy="20" r="1.5" fill="#5ea245"/></svg></span></span><span><strong>Luigis Foodtruck</strong><small>Del råvarerne med brøker, og byg din egen burger.</small></span><span aria-hidden="true">→</span></a>${incomingBanner}${ninjaBanner}${runnerBanner}${skakBanner}</nav>`;
  }

  function enhanceRunnerBanner(root) {
    const videos = [...(root || document).querySelectorAll(".runner-banner-loop, .fps-banner-loop")];
    if (!videos.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const video of videos) video.remove();
      return;
    }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const video = entry.target;
        if (entry.isIntersecting) {
          if (video.preload === "none") video.preload = "metadata";
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      }
    }, { rootMargin: "120px" });
    for (const video of videos) io.observe(video);
  }

  function renderStudentHome() { queueMicrotask(consumeDeepLink); syncTrackedExercise();
    window.JacobModules?.loadCss?.("negative-number-line.css?v=5")?.catch(err => console.error(err));
    const availableTopics = isGuest() ? Object.keys(TOPICS).filter(topic => GUEST_TOPICS.has(topic)) : Object.keys(TOPICS);
    const stats = availableTopics.map(topic => ({ topic, ...getStats(state.user, topic) }));
    const total = practiceResults(state.user).length;
    const guestCopy = isGuest() ? `<p class="guest-session-note">Din træning er midlertidig og slettes, når du forlader siden.</p>` : "";
    app.innerHTML = `${header()}<div class="page student-home-layout">${renderMathTower(availableTopics)}<div class="student-home-content"><section class="hero-line"><div><span class="eyebrow">Din træning</span><h1>Hej ${escapeHtml(state.user.name)}!</h1><p data-i18n-key="home_prompt">Hvad vil du øve i dag?</p>${guestCopy}</div><div class="streak"><span>I alt løst</span><strong>${total} opgaver</strong></div></section>${renderPracticeLeaderboardCard()}${homeGameLinks()}<h2 class="section-label">Vælg et område</h2>${renderTopicTower(availableTopics)}<h2 class="section-label">Dine seneste tal</h2><section class="recent-strip">${stats.map(s => `<article class="mini-stat"><span>${TOPICS[s.topic].name}</span><strong>${s.count ? Math.round(s.accuracy*100)+" %" : "Ny"}</strong><small>${s.count ? s.avgTime.toFixed(1)+" sek. i snit" : "Klar til første opgave"}</small></article>`).join("")}</section></div></div>`;
    mountQuest(availableTopics);
    enhanceRunnerBanner(app);
    if (usingCentralDatabase && !isGuest()) void refreshPracticeLeaderboard({ prompt:true });
  }
  function renderStudentPassword() { syncTrackedExercise();
    app.innerHTML = `${header()}<div class="page"><section class="class-manager"><div class="class-manager-title"><div><span class="eyebrow">Min profil</span><h1>Skift adgangskode</h1><p>Vælg en ny adgangskode til din bruger.</p></div></div><form id="student-password-form" class="student-form"><div class="field"><label for="current-password">Nuværende adgangskode</label><input id="current-password" name="currentPassword" type="password" autocomplete="current-password" required></div><div class="field"><label for="new-password">Ny adgangskode</label><input id="new-password" name="newPassword" type="password" autocomplete="new-password" required></div><div class="field"><label for="confirm-password">Gentag ny adgangskode</label><input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" required></div><p id="password-error" class="student-error" role="alert"></p><div class="student-manager-buttons"><button class="btn" type="submit">Gem adgangskode</button><button class="btn secondary" type="button" data-action="home">Annuller</button></div></form></section></div>`;
    document.getElementById("current-password").focus();
  }
  function stopMatrixDrillTimer() {
    if (matrixDrillTimerId) clearInterval(matrixDrillTimerId);
    matrixDrillTimerId = null;
  }
  function formatMatrixDrillTime(milliseconds) {
    const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
    return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
  }
  function matrixDrillIsGreen(attempt) {
    return Boolean(attempt?.correct && recordedTime(attempt) <= 4);
  }
  function matrixDrillCellStyle(attempt) {
    if (!attempt?.correct || recordedTime(attempt) >= 10) return "--cell-color:hsl(0 72% 78%)";
    if (matrixDrillIsGreen(attempt)) return "--cell-color:hsl(138 55% 72%)";
    const hue = Math.round(138 * (10 - recordedTime(attempt)) / 6);
    return `--cell-color:hsl(${hue} 68% 76%)`;
  }
  function matrixDrillPairKey(topic, pair) {
    return topic === "divisionDrill" ? `${pair.knownFactor}-${pair.quotient}` : `${pair.row}-${pair.column}`;
  }
  function createDivisionDrillLayout() {
    const facts = TABLE_DRILL_VALUES.flatMap(knownFactor => TABLE_DRILL_VALUES.map(quotient => ({
      knownFactor,
      quotient,
      dividend:knownFactor * quotient,
      unknownAxis:Math.random() < .5 ? "row" : "column",
    })));
    return shuffle(facts).map((fact,index) => ({ ...fact, gridRow:Math.floor(index / 9) + 1, gridColumn:index % 9 + 1 }));
  }
  function divisionDrillLayoutData(layout) {
    return (layout || []).map(({knownFactor,quotient,unknownAxis}) => [knownFactor,quotient,unknownAxis]);
  }
  function matrixDrillPairFromKey(drill, key) {
    if (drill.topic === "divisionDrill") return drill.layout.find(pair => matrixDrillPairKey(drill.topic,pair) === key);
    const [row,column]=key.split("-").map(Number);
    return { row, column };
  }
  function previousTableDrillTroublePairs(user, excludedSessionId = null) {
    const masteryByPair = new Map();
    practiceResults(user)
      .filter(item => item.topic === "tableDrill" && item.drillSessionId && item.drillSessionId !== excludedSessionId)
      .sort((left,right) => new Date(left.timestamp).getTime() - new Date(right.timestamp).getTime())
      .forEach(item => {
        const match=String(item.problem || "").match(/^(\d+)\s*×\s*(\d+)$/);
        const row=Number(item.drillRow || match?.[1]);
        const column=Number(item.drillColumn || match?.[2]);
        if (!TABLE_DRILL_VALUES.includes(row) || !TABLE_DRILL_VALUES.includes(column)) return;
        const key=`${row}-${column}`;
        const mastery=masteryByPair.get(key) || {row,column,isTrouble:false,fastStreak:0};
        const fastAndCorrect=item.correct && recordedTime(item) < 4;
        if (!fastAndCorrect) {
          mastery.isTrouble=true;
          mastery.fastStreak=0;
        } else if (mastery.isTrouble) {
          mastery.fastStreak++;
          if (mastery.fastStreak >= 5) {
            mastery.isTrouble=false;
            mastery.fastStreak=0;
          }
        }
        masteryByPair.set(key,mastery);
      });
    return [...masteryByPair.values()]
      .filter(({isTrouble}) => isTrouble)
      .map(({row,column}) => ({row,column}));
  }
  async function finalizeMatrixDrillSession(status = "abandoned") {
    const drill=state.matrixDrill;
    if (!drill || drill.finalizedAt || isGuest()) return;
    const endedAt=Date.now();
    drill.finalizedAt=endedAt;
    const sessionTopic=DRILL_SESSION_TOPICS[drill.topic];
    const marker={topic:sessionTopic,recordType:sessionTopic,problem:`${TOPICS[drill.topic].name} session`,correct:true,responseTime:0,timestamp:new Date(endedAt).toISOString(),drillSessionId:drill.sessionId,drillStartedAt:new Date(drill.startedAt).toISOString(),drillEndedAt:new Date(endedAt).toISOString(),drillStatus:status,drillExpectedCells:drill.pairs.length,drillTroubleRound:drill.troubleRound,drillType:drill.topic};
    if (drill.topic === "divisionDrill") marker.divisionDrillLayout=divisionDrillLayoutData(drill.layout);
    try {
      if (usingCentralDatabase) { marker.remoteId=await appendCurrentPracticeResult(marker); state.user.results.push(marker); }
      else { state.user.results.push(marker); await save(); }
    } catch (error) {
      drill.finalizedAt=null;
      console.error(`${TOPICS[drill.topic].name}-sessionen kunne ikke afsluttes`,error);
    }
  }
  function updateMatrixDrillTimer() {
    const timer = document.getElementById("matrix-drill-time");
    const drill = state.matrixDrill;
    if (!timer || !drill) return;
    timer.textContent = formatMatrixDrillTime((drill.completedAt || Date.now()) - drill.startedAt);
  }
  function startMatrixDrill(topic, options = {}) {
    if (!MATRIX_DRILL_TOPICS.has(topic)) return;
    stopErlingAudio(); stopKaptajnAudio(); stopLuigiAudio();
    const previousMode=state.matrixDrill?.confirmationMode || "enter";
    stopMatrixDrillTimer();
    const layout = topic === "divisionDrill" ? (options.layout || createDivisionDrillLayout()) : null;
    const allPairs = topic === "divisionDrill" ? layout : TABLE_DRILL_VALUES.flatMap(row => TABLE_DRILL_VALUES.map(column => ({ row, column })));
    const pairs = options.pairs?.length ? options.pairs : allPairs;
    const cells = { ...(options.cells || {}) };
    pairs.forEach(pair => delete cells[matrixDrillPairKey(topic,pair)]);
    state.matrixDrill = {
      topic,
      sessionId:`${topic === "divisionDrill" ? "dd" : "td"}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`,
      layout,
      pairs:shuffle(pairs),
      currentIndex:0,
      cells,
      roundResults:{},
      errors:0,
      startedAt:Date.now(),
      completedAt:null,
      finalizedAt:null,
      confirmationMode:options.confirmationMode || previousMode,
      troubleRound:Boolean(options.pairs),
      previousTroubleRound:Boolean(options.previousTroubles),
    };
    state.selectedTopic=topic; state.questionNumber=1; state.sessionCorrect=0; state.sessionAnswers=[]; state.view="exercise";
    matrixDrillTimerId = setInterval(updateMatrixDrillTimer, 1000);
    newTask();
  }
  function newTask() { syncTrackedExercise();
    closeNegativeNumberLine();
    if (!state.user || state.view !== "exercise") return;
    const topic = state.selectedTopic === "mixed" ? chooseWeightedTopic(state.user) : state.selectedTopic;
    if (topic === "subtractionDrill" && state.subtractionDrillTroubles) {
      const remaining=syncSubtractionDrillTroubles(state.user);
      if (!remaining.length) {
        state.task=null; state.answered=false; markTrackedExerciseComplete(); renderSubtractionDrillComplete(); return;
      }
    }
    if (MATRIX_DRILL_TOPICS.has(topic)) {
      const drill = state.matrixDrill;
      const pair = drill?.pairs[drill.currentIndex];
      if (!pair) {
        if (drill && !drill.completedAt) { drill.completedAt=Date.now(); finalizeMatrixDrillSession("completed"); markTrackedExerciseComplete(); }
        stopMatrixDrillTimer(); state.task=null; state.answered=false; renderMatrixDrill(); return;
      }
      state.task = topic === "divisionDrill"
        ? makeTask("divisionDrill", `${pair.dividend} ÷ ${pair.knownFactor}`, pair.quotient, "", pair)
        : makeTask("tableDrill", `${pair.row} × ${pair.column}`, pair.row * pair.column, "", pair);
      state.taskStartedAt=Date.now(); state.answered=false; renderMatrixDrill(); return;
    }
    const example = state.selectedTopic === "negatives" ? [[1, "+", -3], [4, "−", -2], [2, "×", -3], [-2, "×", -3]][state.questionNumber - 1] : undefined;
    state.task = MathModules[topic].generate(getStats(state.user, topic).level, state.user, example);
    state.taskStartedAt = Date.now(); state.answered = false;
    renderExercise();
  }
  function renderAdditionExerciseHeatmap(user) {
    const grouped=additionPairStats(user);
    const values=Array.from({length:10}, (_, number) => number);
    const cells=left => values.map(right => {
      const items=grouped.get(`${left}-${right}`) || [];
      const latest=[...items].sort((a,b)=>new Date(b.timestamp)-new Date(a.timestamp))[0];
      const mastery=drillMastery(items);
      const average=items.length ? items.reduce((sum,item)=>sum+recordedTime(item),0)/items.length : 0;
      const color=!items.length ? '#e8e8e6' : mastery.learned ? '#8ed9b1' : latest.correct ? responseTimeColor(average) : '#ed9b96';
      const status=!items.length ? 'ikke øvet endnu' : mastery.learned ? 'lært' : latest.correct ? `senest korrekt, ${mastery.streak}/3 hurtige i træk` : 'senest forkert';
      return `<td class="addition-heatmap-cell${mastery.learned ? ' learned' : ''}${latest && !latest.correct ? ' wrong' : ''}" style="--addition-cell-color:${color}" title="${left} + ${right}: ${status}" aria-label="${left} plus ${right}: ${status}">${mastery.learned ? '✓' : ''}</td>`;
    }).join('');
    const learned=[...grouped.values()].filter(items=>drillMastery(items).learned).length;
    return `<section class="addition-exercise-heatmap" aria-labelledby="addition-heatmap-title"><header><div><span class="eyebrow">Dit pluskort</span><h2 id="addition-heatmap-title">Alle étcifrede pluspar</h2></div><strong>${learned}/100</strong></header><p>Grøn = lært · rød = senest forkert · lysere felter er ikke øvet endnu.</p><div class="addition-heatmap-scroll"><table><thead><tr><th aria-hidden="true">+</th>${values.map(value=>`<th scope="col">${value}</th>`).join('')}</tr></thead><tbody>${values.map(left=>`<tr><th scope="row">${left}</th>${cells(left)}</tr>`).join('')}</tbody></table></div></section>`;
  }
  function additionColumnCurrent(task) {
    const column = task.columnIndex === 0 ? "ones" : "tens";
    const top = column === "ones" ? task.a % 10 : Math.floor(task.a / 10) % 10;
    const bottom = column === "ones" ? task.b % 10 : Math.floor(task.b / 10) % 10;
    const carryIn = column === "ones" ? 0 : Number(task.carries?.[0] || 0);
    const total = top + bottom + carryIn;
    return { column, top, bottom, carryIn, total, result:total % 10, carryOut:Math.floor(total / 10) };
  }

  function additionColumnResultKey(columnIndex) {
    return columnIndex === 0 ? "result-ones" : "result-tens";
  }

  function additionColumnCarryKey(columnIndex) {
    return columnIndex === 0 ? "carry-tens" : "result-hundreds";
  }

function additionColumnTokenPresentation(token, current, task) {
    if (token.id === "carry-tens") {
      return {
        caption:"10",
        ariaLabel:`${token.value} i tierkolonnen; det er 10`,
        heading:"Hvor skal 10-eren hen?",
        instruction:"Find pladsen til menten, som skal bruges i næste kolonne.",
      };
    }
    if (token.id === "result-hundreds") {
      return {
        caption:"100",
        ariaLabel:"1 på hundredepladsen; det er 100",
        heading:"Hvor skal 100-tallet hen?",
        instruction:"Find den rigtige plads i resultatet.",
      };
    }
    const place = token.id === "result-ones" ? "ener" : "tier";
    return {
      caption:place,
      ariaLabel:`${token.value} som ${place}-ciffer`,
      heading:`Hvor skal ${place}-cifret fra ${current.total} hen?`,
      instruction:"Find den rigtige plads i regnestykket.",
    };
  }

  function additionColumnSlot(task, id, label, value, extraClass = "") {
    const filled = value !== undefined && value !== null;
    const interactive = !filled && !state.answered && task.phase !== "answer";
    const tag = interactive ? "button" : "span";
    return `<${tag} class="column-addition-slot ${extraClass} ${filled ? "filled" : ""}"${interactive ? ` type="button" data-addition-drop="${id}"` : ""} aria-label="${label}${filled ? `: ${value}` : ""}">${filled ? escapeHtml(value) : ""}</${tag}>`;
  }

    function renderColumnAdditionFigure(task) {
    const current = additionColumnCurrent(task);
    const aTens = Math.floor(task.a / 10) % 10;
    const aOnes = task.a % 10;
    const bTens = Math.floor(task.b / 10) % 10;
    const bOnes = task.b % 10;
    const carryTens = task.placed?.["carry-tens"];
    const hundredsResult = task.placed?.["result-hundreds"];
    const tensResult = task.placed?.["result-tens"];
    const onesResult = task.placed?.["result-ones"];
    const carryRow = `<div class="column-addition-row column-addition-carry-row" aria-label="Mente-tal"><span></span><span class="column-addition-empty"></span>${additionColumnSlot(task, "carry-tens", "Mente over tierkolonnen", carryTens, "column-addition-carry-slot")}<span class="column-addition-empty"></span></div>`;
    const tokenPlaceOrder = { "result-hundreds":0, "carry-tens":1, "result-tens":1, "result-ones":2 };
    const activeTokenId = task.tokens?.[task.activeTokenIndex]?.id;
    const tokens = [...(task.tokens || [])].sort((left, right) => (tokenPlaceOrder[left.id] ?? 3) - (tokenPlaceOrder[right.id] ?? 3)).map(token => {
      const used = task.placed?.[token.id] !== undefined;
      const active = !used && token.id === activeTokenId && !state.answered;
      const presentation = additionColumnTokenPresentation(token, current, task);
      return `<button type="button" class="column-addition-token ${active ? "ready" : ""} ${used ? "used" : ""} ${task.selectedToken === token.id ? "selected" : ""}" data-addition-token="${token.id}" aria-label="${presentation.ariaLabel}" aria-grabbed="false" aria-pressed="${task.selectedToken === token.id}" ${active ? "" : "disabled"}><span class="column-addition-token-value">${token.value}</span><small class="column-addition-token-place">${presentation.caption}</small></button>`;
    }).join("");
    const tokenTray = tokens ? `<div class="column-addition-token-tray" aria-label="Tal der skal trækkes">${tokens}</div>` : "";
    const hundreds = task.answer >= 100
      ? additionColumnSlot(task, "result-hundreds", "Hundredepladsen i resultatet", hundredsResult, "column-addition-result-hundreds")
      : `<span class="column-addition-empty"></span>`;
    return `<div class="column-addition-figure" role="group" aria-label="${task.a} plus ${task.b} stillet op lodret">
      <div class="column-addition-work">
        ${carryRow}
        <div class="column-addition-row column-addition-number-row"><span class="column-addition-sign"></span><span class="column-addition-empty"></span><span class="column-addition-digit">${aTens}</span><span class="column-addition-digit">${aOnes}</span></div>
        <div class="column-addition-row column-addition-number-row"><span class="column-addition-sign">+</span><span class="column-addition-empty"></span><span class="column-addition-digit">${bTens}</span><span class="column-addition-digit">${bOnes}</span></div>
        <div class="column-addition-rule" aria-hidden="true"></div>
        <div class="column-addition-row column-addition-result-row"><span></span>${hundreds}${additionColumnSlot(task, "result-tens", "Tierpladsen i resultatet", tensResult, "column-addition-result-tens")}${additionColumnSlot(task, "result-ones", "Enerpladsen i resultatet", onesResult, "column-addition-result-ones")}</div>
      </div>
      ${tokenTray}
      ${task.phase !== "answer" && !state.answered ? `<p class="column-addition-placement-note">Træk cifret til den rigtige plads. Du kan også trykke på cifret og derefter på en plads.</p>` : ""}
      <span class="column-addition-current" aria-hidden="true">${current.column === "ones" ? "enerkolonne" : "tierkolonne"}</span>
    </div>`;
  }

  function renderColumnAdditionInstruction(task) {
    const current = additionColumnCurrent(task);
    if (state.answered && task.resultCorrect) {
      const progress = additionColumnLevelProgress(state.user, task.levelIndex);
      const levelDone = progress.completed === progress.total && task.levelIndex < COLUMN_ADDITION_LEVELS.length - 1;
      return `<div class="column-addition-message success"><strong>${levelDone ? "Niveauet er gennemført!" : "Opgaven er løst!"}</strong><span>${task.a} + ${task.b} = ${task.answer}</span><small>${levelDone ? "Næste opgave åbner næste niveau." : "Begge kolonner og alle mente-tal er placeret rigtigt."}</small><button class="btn full" type="button" data-action="next-column-addition">Næste opgave →</button></div>`;
    }
    if (state.answered) {
      const wrongColumn = task.wrongColumn || current;
      const expression = wrongColumn.carryIn ? `${wrongColumn.carryIn} + ${wrongColumn.top} + ${wrongColumn.bottom}` : `${wrongColumn.top} + ${wrongColumn.bottom}`;
      return `<div class="column-addition-message correction" role="alert"><strong>Ikke helt.</strong><span>${expression} = ${wrongColumn.total}</span><small>Prøv næste stykke, og arbejd fra højre mod venstre.</small><button class="btn secondary full" type="button" data-action="next-column-addition">Næste opgave</button></div>`;
    }
    if (task.phase === "answer") {
      const expression = current.carryIn ? `${current.carryIn} + ${current.top} + ${current.bottom}` : `${current.top} + ${current.bottom}`;
      const columnName = current.column === "ones" ? "enerkolonnen" : "tierkolonnen";
      return `<div class="column-addition-prompt"><span class="eyebrow">${current.column === "ones" ? "Trin 1" : "Næste kolonne"}</span><h2>Hvad er ${expression}?</h2><p>Skriv summen for ${columnName}.</p>${columnAdditionKeypad(task)}</div>`;
    }
    const token = task.tokens?.[task.activeTokenIndex];
    if (!token) return "";
    const presentation = additionColumnTokenPresentation(token, current, task);
    return `<div class="column-addition-prompt"><span class="eyebrow">Rigtigt!</span><h2>${presentation.heading}</h2><p>${presentation.instruction}</p></div>`;
  }

  function columnAdditionKeypad(task) {
    return `<form class="column-addition-answer" id="column-addition-answer-form"><label class="sr-only" for="column-addition-answer">Skriv summen</label><output class="column-addition-answer-preview" aria-live="polite">${task.input || "?"}</output><input class="sr-only" id="column-addition-answer" name="answer" value="${escapeHtml(task.input)}" readonly><div class="keypad column-addition-keypad" aria-label="Taltastatur">${[...SINGLE_DIGITS.slice(1),0].map(number => `<button class="key" type="button" data-addition-key="${number}">${number}</button>`).join("")}<button class="key utility" type="button" data-addition-key="delete">Slet</button><button class="key enter" type="submit">Bekræft</button></div></form>`;
  }

function columnMultiplicationSteps(task) {
    const tens = Math.floor(task.a/10), ones = task.a%10, topTens = Math.floor(task.b/10), topOnes = task.b%10;
    const first = tens*topOnes, carry = Math.floor(first/10), second = tens*topTens, sum = second+carry, add = topTens+first%10;
    const addCarry = Math.floor(add/10);
    return [
      { title:`Hvad er ${ones} gange ${topOnes}?`, hint:"Træk svaret til den rigtige plads i første delprodukt.", targets:[["first-ones",topOnes,"palette"]] },
      { title:`Hvad er ${ones} gange ${topTens}?`, hint:"Gør første delprodukt færdigt.", targets:[["first-tens",topTens,"palette"]] },
      { title:"Hvad skal du nu?", hint:"Næste delprodukt er tiere. Vis forskydningen med et ciffer.", targets:[["second-ones",0,"palette"]] },
      { title:`Hvad er ${tens} gange ${topOnes}?`, hint:"Byg det tocifrede svar i mellemregningen.", targets:[["work-tens",Math.floor(first/10),"palette"],["work-ones",first%10,"palette"]] },
      { title:"Hvor skal cifrene hen?", hint:"Flyt ét ciffer til andet delprodukt og ét til menten.", targets:[["second-tens",first%10,"work-ones"],["carry-mul",carry,"work-tens"]] },
      { title:`Hvad er ${tens} gange ${topTens}?`, hint:"Byg svaret i mellemregningen, før du bruger menten.", targets:[["work-tens",Math.floor(second/10),"palette"],["work-ones",second%10,"palette"]] },
      { title:"Rigtigt. HUSK MENTEN!", hint:"Træk menten ned til mellemregningen.", targets:[["work-carry",carry,"carry-mul"]] },
      { title:`Hvad er ${second} plus ${carry}?`, hint:"Byg summen under stregen i mellemregningen.", targets:[["work-sum-tens",Math.floor(sum/10),"palette"],["work-sum-ones",sum%10,"palette"]] },
      { title:"Hvor skal cifrene hen?", hint:"Flyt summen til de rigtige pladser i andet delprodukt.", targets:[["second-hundreds",sum%10,"work-sum-ones"],["second-thousands",Math.floor(sum/10),"work-sum-tens"]] },
      { title:`Hvad er ${topOnes} + 0?`, hint:"Begynd additionen i højre side.", targets:[["result-ones",topOnes,"palette"]] },
      { title:`Hvad er ${topTens} + ${first%10}?`, hint:"Placer resultatets tier og menten i hver sin plads.", targets:[["result-tens",add%10,"palette"],["carry-add",addCarry,"palette"]] },
      { title:`Hvad er ${addCarry} + ${sum%10}?`, hint:"Find pladsen i det endelige resultat.", targets:[["result-hundreds",sum%10+addCarry,"palette"]] },
      { title:"Sidste træk!", hint:"Flyt det sidste ciffer fra andet delprodukt eller vælg det i Cifre til regnestykket.", targets:[["result-thousands",Math.floor(sum/10),["second-thousands","palette"]]] },
    ];
  }
  function columnMultiplicationStep(task) { return columnMultiplicationSteps(task)[task.stepIndex] || null; }
  function columnMultiplicationSourceValue(task, key) { return key.startsWith("palette:") ? Number(key.slice(8)) : task.placed[key]; }
  function columnMultiplicationTargetAllows(target, source) { return Array.isArray(target[2]) ? target[2].includes(source) : target[2]===source; }
  function columnMultiplicationSourceAllowed(task, key) {
    const kind=key.startsWith("palette:") ? "palette" : key;
    return Boolean(columnMultiplicationStep(task)?.targets.some(t=>!task.stageDone[t[0]] && columnMultiplicationTargetAllows(t,kind))) &&
      (kind==="palette" || task.placed[key]!==undefined);
  }
  function columnMultiplicationOperandIds(task) {
    return [
      ["multiplier-ones","multiplicand-ones"],
      ["multiplier-ones","multiplicand-tens"],
      ["multiplier-tens"],
      ["multiplier-tens","multiplicand-ones"],
      ["work-tens","work-ones"],
      ["multiplier-tens","multiplicand-tens"],
      ["work-tens","work-ones","carry-mul"],
      ["work-tens","work-ones","work-carry"],
      ["work-sum-tens","work-sum-ones"],
      ["first-ones","second-ones"],
      ["first-tens","second-tens"],
      ["carry-add","second-hundreds"],
      ["second-thousands"],
    ][task.stepIndex] || [];
  }
  function columnMultiplicationSlot(task, id, label) {
    const step=columnMultiplicationStep(task), value=task.placed[id], filled=value!==undefined;
    const target=!state.answered && !filled && Boolean(step?.targets.length);
    const source=!state.answered && filled && step?.targets.some(t=>columnMultiplicationTargetAllows(t,id) && !task.stageDone[t[0]]);
    const tag=target||source?"button":"span";
    const attrs=(tag==="button"?' type="button"':"")+(target?` data-multiply-target="${id}"`:"")+(source?` data-multiply-source="${id}" aria-grabbed="false"`:"");
    return `<${tag} class="multi-slot ${filled?"filled":""} ${filled&&columnMultiplicationOperandIds(task).includes(id)?"multi-operand":""} ${source?"source":""} ${task.selectedSource===id?"selected":""}"${attrs} aria-label="${label}${filled?`: ${value}`:""}">${filled?value:""}</${tag}>`;
  }
  function renderColumnMultiplicationFigure(task) {
    const tens=Math.floor(task.a/10), ones=task.a%10, topTens=Math.floor(task.b/10), topOnes=task.b%10;
    const labels={
      "first-ones":"Enerplads i første delprodukt","first-tens":"Tierplads i første delprodukt",
      "second-ones":"Enerplads i andet delprodukt","second-tens":"Tierplads i andet delprodukt",
      "second-hundreds":"Hundredplads i andet delprodukt","second-thousands":"Tusindplads i andet delprodukt",
      "carry-mul":"Mente til multiplikationen","carry-add":"Mente til additionen",
      "result-ones":"Enerplads i resultatet","result-tens":"Tierplads i resultatet",
      "result-hundreds":"Hundredplads i resultatet","result-thousands":"Tusindplads i resultatet",
      "work-tens":"Tierplads i mellemregningen","work-ones":"Enerplads i mellemregningen",
      "work-carry":"Mente under mellemregningen","work-sum-tens":"Tierplads i mellemregningens sum",
      "work-sum-ones":"Enerplads i mellemregningens sum",
    };
    const slot=id=>columnMultiplicationSlot(task,id,labels[id]);
    const empty=()=>'<span class="multi-empty" aria-hidden="true"></span>';
    const activeOperands=new Set(columnMultiplicationOperandIds(task));
    const digit=(value,id)=>`<span class="multi-digit ${activeOperands.has(id)?"multi-operand":""}">${value}</span>`;
    const row=(sign,cells,extra="")=>`<div class="multi-row ${extra}"><span class="multi-sign">${sign}</span>${cells.join("")}</div>`;
    const step=columnMultiplicationStep(task), paletteEnabled=!state.answered && Boolean(step?.targets.some(t=>columnMultiplicationTargetAllows(t,"palette")));
    const palette=SINGLE_DIGITS.map(n=>`<button type="button" class="multi-palette-digit ${task.selectedSource===`palette:${n}`?"selected":""}" data-multiply-source="palette:${n}" aria-label="Ciffer ${n}" aria-grabbed="false" ${paletteEnabled?"":"disabled"}>${n}</button>`).join("");
    return `<div class="multi-board">
      <div class="multi-calculation" role="group" aria-label="${task.a} gange ${task.b} med delprodukter nedenunder">
        ${row("",[empty(),empty(),task.stepIndex>=4?slot("carry-mul"):empty(),empty()],"multi-carry-row")}
        <div class="multi-expression" aria-label="${task.a} gange ${task.b} på én linje">${digit(tens,"multiplier-tens")}${digit(ones,"multiplier-ones")}<span class="multi-sign">×</span>${digit(topTens,"multiplicand-tens")}${digit(topOnes,"multiplicand-ones")}</div>
        <div class="multi-rule" aria-hidden="true"></div>
        ${row("",[empty(),empty(),slot("first-tens"),slot("first-ones")],"multi-partial-row")}
        ${task.stepIndex>=10?row("",[empty(),slot("carry-add"),empty(),empty()],"multi-carry-row multi-add-carry-row"):""}
        ${task.stepIndex>=2?row("+",[slot("second-thousands"),slot("second-hundreds"),slot("second-tens"),slot("second-ones")],"multi-partial-row multi-second-row"):""}
        ${task.stepIndex>=9?`<div class="multi-rule" aria-hidden="true"></div>${row("=",[slot("result-thousands"),slot("result-hundreds"),slot("result-tens"),slot("result-ones")],"multi-result-row")}`:""}
      </div>
      <div class="multi-palette"><span>Cifre til regnestykket</span><div class="multi-palette-grid" role="group" aria-label="Cifre 0 til 9">${palette}</div><small>Træk et ciffer, eller tryk på det og derefter på en tom plads.</small></div>
    </div>`;
  }
  function renderColumnMultiplicationWork(task) {
    if (task.stepIndex < 3 || task.stepIndex > 8 || state.answered) return "";
    const tens=Math.floor(task.a/10), topTens=Math.floor(task.b/10), topOnes=task.b%10;
    const label=task.stepIndex<=4?`${tens} × ${topOnes}`:`${tens} × ${topTens}`;
    const slot=(id,name)=>columnMultiplicationSlot(task,id,name);
    return `<div class="multi-work" role="group" aria-label="Mellemregning">
      <strong>Mellemregning</strong><span class="multi-work-label">${label}</span>
      <div class="multi-work-row"><span></span>${slot("work-tens","Tierplads i mellemregningen")}${slot("work-ones","Enerplads i mellemregningen")}</div>
      ${task.stepIndex>=6?`<div class="multi-work-row"><span class="multi-work-sign">+</span><span></span>${slot("work-carry","Mente under mellemregningen")}</div>`:""}
      ${task.stepIndex>=7?`<div class="multi-work-rule" aria-hidden="true"></div><div class="multi-work-row"><span class="multi-work-sign">=</span>${slot("work-sum-tens","Tierplads i mellemregningens sum")}${slot("work-sum-ones","Enerplads i mellemregningens sum")}</div>`:""}
    </div>`;
  }
  function renderColumnMultiplicationInstruction(task) {
    if (state.answered) return `<div class="multi-success" role="status"><span>Opgaven er løst</span><h2>FLOT!</h2><p>${task.a} × ${task.b} = <strong>${task.answer}</strong></p><button type="button" class="btn full" data-action="next-column-multiplication">Næste gangestykke →</button></div>`;
    if (task.stepIndex>=13) return `<div class="multi-prompt"><span class="eyebrow">Trin 14 af 14</span><h2>FLOT!</h2><p>Resultatet er ${task.answer}. Gem øvelsen for at fortsætte.</p><button type="button" class="btn" data-action="retry-column-multiplication">Gem opgaven</button></div>`;
    const step=columnMultiplicationStep(task), selected=task.selectedSource?columnMultiplicationSourceValue(task,task.selectedSource):null;
    return `<div class="multi-prompt" aria-live="polite"><span class="eyebrow">Trin ${task.stepIndex+1} af 14</span><h2>${step.title}</h2><p>${step.hint}</p>${selected!==null&&selected!==undefined?`<p class="multi-selected">Ciffer ${selected} valgt. Vælg en plads.</p>`:""}<p class="multi-help">Vælg selv den rigtige plads i regnestykket.</p></div>`;
  }
  function renderColumnMultiplication() {
    const task=state.task, stepNumber=Math.min(task.stepIndex+1,14);
    app.innerHTML=`${header()}<div class="page multi-page">
      <div class="exercise-head"><button class="btn secondary" data-action="home">← Vælg emne</button>${exerciseLeaderboardLink(task.topic)}<span class="topic-tag">${TOPICS[task.topic].name}</span></div>
      <section class="multi-card">
        <header class="multi-card-head"><div><span class="question-number">Opgave ${state.questionNumber}</span><strong>${task.a} × ${task.b}</strong></div><span>Trin ${stepNumber} / 14</span></header>
        <div class="multi-progress" role="progressbar" aria-valuemin="0" aria-valuemax="14" aria-valuenow="${stepNumber}" aria-label="Øvelsens trin"><span style="width:${stepNumber/14*100}%"></span></div>
        <div class="multi-layout"><div class="multi-figure">${renderColumnMultiplicationFigure(task)}</div><div class="multi-controls">${renderColumnMultiplicationInstruction(task)}${renderColumnMultiplicationWork(task)}<p class="multi-error" role="alert">${escapeHtml(task.stepError||"")}</p></div></div>
      </section>
    </div>`;
  }

  async function completeColumnMultiplicationTask() {
    const task=state.task;
    if (!task || task.topic!=="multiplicationColumn" || task.saving || state.answered) return;
    const digits=["result-thousands","result-hundreds","result-tens","result-ones"].map(id=>task.placed[id]);
    if (digits.some(value=>value===undefined) || Number(digits.join(""))!==task.answer) {
      task.stepError="Resultatet passer ikke. Kontrollér cifrene."; renderColumnMultiplication(); return;
    }
    task.saving=true; state.answered=true; state.sessionAnswers.push(true); state.sessionCorrect++;
    renderColumnMultiplication();
    const result={ topic:task.topic, problem:task.expression, answer:task.answer, correctAnswer:task.answer, correct:true,
      responseTime:+Math.max(.1,(Date.now()-state.taskStartedAt)/1000).toFixed(2), timestamp:new Date().toISOString(),
      multiplicationColumnSteps:13, multiplicationColumnMistakes:task.mistakes };
    const saved=await persistGuidedArithmeticResult(result);
    task.saving=false;
    if (!saved) {
      state.answered=false; state.sessionAnswers.pop(); state.sessionCorrect--;
      task.stepError="Opgaven kunne ikke gemmes. Prøv igen.";
    }
    if (state.task===task && state.view==="exercise") renderColumnMultiplication();
  }
  function completeColumnMultiplicationDrop(sourceKey,targetId) {
    const task=state.task;
    if (!task || task.topic!=="multiplicationColumn" || state.answered || task.saving) return;
    const step=columnMultiplicationStep(task);
    const target=step?.targets.find(item=>item[0]===targetId && !task.stageDone[item[0]]);
    const value=columnMultiplicationSourceValue(task,sourceKey), kind=sourceKey.startsWith("palette:")?"palette":sourceKey;
    if (!target || !columnMultiplicationTargetAllows(target,kind) || value!==target[1]) {
      task.mistakes++; task.selectedSource=null;
      task.stepError="Prøv igen. Vælg det rigtige ciffer og den rigtige plads.";
      renderColumnMultiplication(); return;
    }
    if (kind!=="palette" && sourceKey!=="second-thousands") delete task.placed[sourceKey];
    task.placed[targetId]=value; task.stageDone[targetId]=true; task.selectedSource=null; task.stepError="";
    if (step.targets.every(item=>task.stageDone[item[0]])) {
      task.stepIndex++; task.stageDone={};
      if (task.stepIndex===13) { void completeColumnMultiplicationTask(); return; }
    }
    renderColumnMultiplication();
  }
  function selectColumnMultiplicationSource(sourceKey) {
    const task=state.task;
    if (!task || task.topic!=="multiplicationColumn" || state.answered || !columnMultiplicationSourceAllowed(task,sourceKey)) return;
    task.selectedSource=sourceKey; task.stepError=""; renderColumnMultiplication();
  }
  function positionColumnMultiplicationGhost(event) {
    if (!columnMultiplicationDrag?.ghost) return;
    columnMultiplicationDrag.ghost.style.left=`${event.clientX-columnMultiplicationDrag.width/2}px`;
    columnMultiplicationDrag.ghost.style.top=`${event.clientY-columnMultiplicationDrag.height/2}px`;
  }
  function beginColumnMultiplicationDrag(event,source) {
    if (event.button!==undefined && event.button!==0) return;
    const task=state.task, sourceKey=source.dataset.multiplySource;
    if (!task || task.topic!=="multiplicationColumn" || state.answered || !columnMultiplicationSourceAllowed(task,sourceKey)) return;
    event.preventDefault();
    const rect=source.getBoundingClientRect(), ghost=source.cloneNode(true);
    ghost.removeAttribute("data-multiply-source"); ghost.removeAttribute("disabled");
    ghost.setAttribute("aria-hidden","true"); ghost.tabIndex=-1; ghost.className="multi-drag-ghost";
    ghost.style.width=`${rect.width}px`; ghost.style.height=`${rect.height}px`;
    document.body.appendChild(ghost);
    source.classList.add("dragging"); source.setAttribute("aria-grabbed","true");
    try { source.setPointerCapture(event.pointerId); } catch {}
    columnMultiplicationDrag={pointerId:event.pointerId,sourceKey,source,ghost,width:rect.width,height:rect.height,startX:event.clientX,startY:event.clientY};
    positionColumnMultiplicationGhost(event);
  }
  function moveColumnMultiplicationDrag(event) {
    if (!columnMultiplicationDrag || event.pointerId!==columnMultiplicationDrag.pointerId) return;
    event.preventDefault(); positionColumnMultiplicationGhost(event);
  }
  function clearColumnMultiplicationDrag() {
    if (!columnMultiplicationDrag) return;
    const {source,ghost,pointerId}=columnMultiplicationDrag;
    source?.classList.remove("dragging"); source?.setAttribute("aria-grabbed","false");
    try { if (source?.hasPointerCapture(pointerId)) source.releasePointerCapture(pointerId); } catch {}
    ghost?.remove(); columnMultiplicationDrag=null;
  }
  function finishColumnMultiplicationDrag(event,cancelled=false) {
    if (!columnMultiplicationDrag || event.pointerId!==columnMultiplicationDrag.pointerId) return;
    const {sourceKey,startX,startY}=columnMultiplicationDrag;
    const zone=document.elementFromPoint(event.clientX,event.clientY)?.closest("[data-multiply-target]");
    const moved=Math.hypot(event.clientX-startX,event.clientY-startY)>9;
    clearColumnMultiplicationDrag();
    if (cancelled || state.task?.topic!=="multiplicationColumn" || state.answered) return;
    if (zone) { completeColumnMultiplicationDrop(sourceKey,zone.dataset.multiplyTarget); return; }
    if (!moved) { selectColumnMultiplicationSource(sourceKey); return; }
    state.task.stepError="Slip cifret i en af de tomme pladser.";
    renderColumnMultiplication();
  }

  function renderColumnAddition() {
    const task = state.task;
    const progress = additionColumnLevelProgress(state.user, task.levelIndex);
    const stats = additionColumnStats(state.user);
    const attempts = Math.min(2, additionColumnCorrectCount(stats.get(task.key)));
    const cycleStart = Math.floor((state.questionNumber - 1) / 10) * 10;
    const cycleAnswers = state.sessionAnswers.slice(cycleStart, cycleStart + 10);
    app.innerHTML = `${header()}<div class="page column-addition-page">
      <div class="exercise-head"><button class="btn secondary" data-action="home">← Vælg emne</button>${exerciseLeaderboardLink(task.topic)}<span class="topic-tag">${TOPICS[task.topic].name}</span></div>
      <section class="column-addition-card">
        <div class="column-addition-card-head"><div><span class="question-number">Opgave ${state.questionNumber}</span><strong>${task.a} + ${task.b}</strong></div><div class="column-addition-level"><span>Niveau ${task.levelIndex + 1}</span><small>${escapeHtml(COLUMN_ADDITION_LEVELS[task.levelIndex].name)}</small></div></div>
        <div class="column-addition-progress" aria-label="Niveauets fremdrift"><span>${progress.completed}/${progress.total} stykker lært</span><strong>Dette stykke: ${attempts}/2</strong></div>
        <div class="column-addition-layout"><div class="column-addition-board">${renderColumnAdditionFigure(task)}</div><div class="column-addition-controls">${renderColumnAdditionInstruction(task)}<p class="column-addition-error" role="alert">${escapeHtml(task.stepError || "")}</p></div></div>
      </section>
      <div class="progress-row" aria-label="Svar i denne runde">${Array.from({length:10},(_,i)=>`<i class="progress-dot ${cycleAnswers[i] === true ? "correct" : cycleAnswers[i] === false ? "wrong" : ""}"></i>`).join("")}</div>
    </div>`;
  }

  async function persistGuidedArithmeticResult(result) {
    state.user.results.push(result);
    try {
      if (usingCentralDatabase && !isGuest()) result.remoteId = await appendCurrentPracticeResult(result);
      else await save();
      return true;
    } catch (error) {
      state.user.results.pop();
      console.error(error);
      return false;
    }
  }

  async function submitColumnAdditionAnswer() {
    const task = state.task;
    if (!task || task.topic !== "additionColumn" || state.answered || task.phase !== "answer") return;
    const current = additionColumnCurrent(task);
    const raw = String(task.input || "").trim();
    if (!/^\d+$/.test(raw)) { task.stepError = "Skriv et svar først."; renderColumnAddition(); return; }
    const answer = Number(raw);
    if (answer !== current.total) {
      const responseTime = Math.max(.1, (Date.now() - state.taskStartedAt) / 1000);
      const result = { topic:task.topic, problem:task.expression, answer, correctAnswer:task.answer, correct:false, responseTime:+responseTime.toFixed(2), timestamp:new Date().toISOString(), additionColumnLevel:task.levelIndex, additionColumnIndex:task.columnIndex, additionColumnExpected:current.total };
      state.answered = true;
      task.resultCorrect = false;
      task.wrongColumn = current;
      state.sessionAnswers.push(false);
      if (!await persistGuidedArithmeticResult(result)) {
        state.answered = false; state.sessionAnswers.pop(); task.resultCorrect = null; task.stepError = "Svaret kunne ikke gemmes. Kontrollér forbindelsen og prøv igen.";
      }
      renderColumnAddition();
      return;
    }
    task.stepError = "";
    const resultKey = additionColumnResultKey(task.columnIndex);
    const carryKey = additionColumnCarryKey(task.columnIndex);
    task.tokens = [{ id:resultKey, value:current.result, kind:"result" }];
    if (current.carryOut) task.tokens.push({ id:carryKey, value:current.carryOut, kind:"carry" });
    task.activeTokenIndex = 0;
    task.pendingDestination = resultKey;
    task.phase = "place-result";
    renderColumnAddition();
  }

  function handleColumnAdditionKey(key) {
    const task = state.task;
    if (!task || task.topic !== "additionColumn" || state.answered || task.phase !== "answer") return;
    if (key === "delete") task.input = String(task.input || "").slice(0, -1);
    else if (/^\d$/.test(key) && String(task.input || "").length < 2) task.input = `${task.input || ""}${key}`;
    else return;
    task.stepError = "";
    renderColumnAddition();
  }

  async function completeColumnAdditionTask() {
    const task = state.task;
    const responseTime = Math.max(.1, (Date.now() - state.taskStartedAt) / 1000);
    const result = { topic:task.topic, problem:task.expression, answer:task.answer, correctAnswer:task.answer, correct:true, responseTime:+responseTime.toFixed(2), timestamp:new Date().toISOString(), additionColumnLevel:task.levelIndex, additionColumnSteps:task.placed };
    state.answered = true;
    task.resultCorrect = true;
    state.sessionAnswers.push(true);
    state.sessionCorrect++;
    if (!await persistGuidedArithmeticResult(result)) {
      state.answered = false; task.resultCorrect = null; state.sessionAnswers.pop(); state.sessionCorrect--; task.stepError = "Svaret kunne ikke gemmes. Kontrollér forbindelsen og prøv igen.";
    }
    renderColumnAddition();
  }

  function completeColumnAdditionDrop(tokenId, targetId) {
    const task = state.task;
    if (!task || task.topic !== "additionColumn" || state.answered || !task.tokens?.length) return;
    const token = task.tokens[task.activeTokenIndex];
    if (!token || token.id !== tokenId) return;
    if (targetId !== token.id) { task.stepError = "Det er ikke den rigtige plads. Se på ener, tier og mente."; renderColumnAddition(); return; }
    task.selectedToken = null;
    task.placed[token.id] = token.value;
    task.stepError = "";
    if (task.activeTokenIndex < task.tokens.length - 1) {
      task.activeTokenIndex++;
      task.phase = "place-carry";
      task.pendingDestination = task.tokens[task.activeTokenIndex].id;
      renderColumnAddition();
      return;
    }
    const current = additionColumnCurrent(task);
    if (token.kind === "carry" && task.columnIndex === 0) {
      task.carries[0] = current.carryOut;
      task.columnIndex = 1;
      task.input = "";
      task.tokens = [];
      task.activeTokenIndex = 0;
      task.pendingDestination = "";
      task.phase = "answer";
      renderColumnAddition();
      return;
    }
    if (task.columnIndex === 0) {
      task.columnIndex = 1;
      task.input = "";
      task.tokens = [];
      task.activeTokenIndex = 0;
      task.pendingDestination = "";
      task.phase = "answer";
      renderColumnAddition();
      return;
    }
    completeColumnAdditionTask();
  }

  function positionColumnAdditionGhost(event) {
    if (!columnAdditionDrag?.ghost) return;
    columnAdditionDrag.ghost.style.left = `${event.clientX - columnAdditionDrag.width / 2}px`;
    columnAdditionDrag.ghost.style.top = `${event.clientY - columnAdditionDrag.height / 2}px`;
  }

  function beginColumnAdditionDrag(event, source) {
    if (event.button !== undefined && event.button !== 0) return;
    const task = state.task;
    if (!task || task.topic !== "additionColumn" || state.answered || source.dataset.additionToken !== task.tokens?.[task.activeTokenIndex]?.id) return;
    event.preventDefault();
    const rect = source.getBoundingClientRect();
    const ghost = source.cloneNode(true);
    ghost.removeAttribute("data-addition-token"); ghost.removeAttribute("disabled"); ghost.setAttribute("aria-hidden", "true"); ghost.tabIndex = -1; ghost.className = "column-addition-drag-ghost"; ghost.style.width = `${rect.width}px`; ghost.style.height = `${rect.height}px`;
    document.body.appendChild(ghost);
    source.classList.add("dragging"); source.setAttribute("aria-grabbed", "true");
    try { source.setPointerCapture(event.pointerId); } catch { /* Pointer capture er ekstra robusthed. */ }
    columnAdditionDrag = { pointerId:event.pointerId, source, ghost, width:rect.width, height:rect.height, startX:event.clientX, startY:event.clientY };
    positionColumnAdditionGhost(event);
  }

  function moveColumnAdditionDrag(event) {
    if (!columnAdditionDrag || event.pointerId !== columnAdditionDrag.pointerId) return;
    event.preventDefault();
    positionColumnAdditionGhost(event);
  }

  function clearColumnAdditionDrag() {
    if (!columnAdditionDrag) return;
    const { source, ghost, pointerId } = columnAdditionDrag;
    source?.classList.remove("dragging"); source?.setAttribute("aria-grabbed", "false");
    try { if (source?.hasPointerCapture(pointerId)) source.releasePointerCapture(pointerId); } catch { /* Kilden kan være fjernet ved en ny visning. */ }
    ghost?.remove(); columnAdditionDrag = null;
  }

function finishColumnAdditionDrag(event, cancelled = false) {
    if (!columnAdditionDrag || event.pointerId !== columnAdditionDrag.pointerId) return;
    const { startX, startY } = columnAdditionDrag;
    const tokenId = state.task?.tokens?.[state.task.activeTokenIndex]?.id;
    const zone = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-addition-drop]");
    const moved = Math.hypot(event.clientX - startX, event.clientY - startY) > 9;
    clearColumnAdditionDrag(); clearColumnMultiplicationDrag();
    if (cancelled || state.task?.topic !== "additionColumn" || state.answered) return;
    if (zone) { completeColumnAdditionDrop(tokenId, zone.dataset.additionDrop); return; }
    if (!moved) {
      state.task.selectedToken = tokenId;
      state.task.stepError = "";
      renderColumnAddition();
      return;
    }
    state.task.stepError = "Slip cifret i en af de tomme pladser.";
    renderColumnAddition();
  }

    function renderSubtractionDrillHeatmap(user) {
    const grouped=subtractionDrillPairStats(user);
    const troubleFacts=subtractionDrillTroubleFacts(user);
    const troubleAction=state.subtractionDrillTroubles
      ? `<button type="button" class="btn secondary" data-action="stop-subtraction-troubles">Tilbage til alle minusstykker</button>`
      : troubleFacts.length
        ? `<button type="button" class="btn" data-action="practice-subtraction-troubles">Øv drillere (${Math.min(3,troubleFacts.length)})</button>`
        : "";
    const values=[...SINGLE_DIGITS];
    const singleCell=(minuend, subtrahend, unavailable=false) => {
      if (unavailable) return `<td class="subtraction-heatmap-cell unavailable" title="${minuend} − ${subtrahend} giver et negativt tal og øves ikke" aria-label="${minuend} minus ${subtrahend}: øves ikke"></td>`;
      const items=grouped.get(`${minuend}-${subtrahend}`) || [];
      const latest=[...items].sort((a,b)=>new Date(b.timestamp)-new Date(a.timestamp))[0];
      const mastery=drillMastery(items);
      const average=items.length ? items.reduce((sum,item)=>sum+recordedTime(item),0)/items.length : 0;
      const color=!items.length ? '#e8e8e6' : mastery.learned ? '#8ed9b1' : latest.correct ? responseTimeColor(average) : '#ed9b96';
      const status=!items.length ? 'ikke øvet endnu' : mastery.learned ? 'lært' : latest.correct ? `senest korrekt, ${mastery.streak}/3 hurtige i træk` : 'senest forkert';
      return `<td class="subtraction-heatmap-cell${mastery.learned ? ' learned' : ''}${latest && !latest.correct ? ' wrong' : ''}" style="--subtraction-cell-color:${color}" title="${minuend} − ${subtrahend}: ${status}" aria-label="${minuend} minus ${subtrahend}: ${status}">${mastery.learned ? '✓' : ''}</td>`;
    };
    const onesCell=(ones, subtrahend) => {
      const items=grouped.get(`ones:${ones}-${subtrahend}`) || [];
      const latest=[...items].sort((a,b)=>new Date(b.timestamp)-new Date(a.timestamp))[0];
      const mastery=drillMastery(items);
      const average=items.length ? items.reduce((sum,item)=>sum+recordedTime(item),0)/items.length : 0;
      const color=!items.length ? '#e8e8e6' : mastery.learned ? '#8ed9b1' : latest.correct ? responseTimeColor(average) : '#ed9b96';
      const status=!items.length ? 'ikke øvet endnu' : mastery.learned ? 'lært' : latest.correct ? `senest korrekt, ${mastery.streak}/3 hurtige i træk` : 'senest forkert';
      return `<td class="subtraction-heatmap-cell${mastery.learned ? ' learned' : ''}${latest && !latest.correct ? ' wrong' : ''}" style="--subtraction-cell-color:${color}" title="X${ones} − ${subtrahend}: ${status}" aria-label="ét-mønster ${ones} minus ${subtrahend}: ${status}">${mastery.learned ? '✓' : ''}</td>`;
    };
    const singleTable=`<section class="subtraction-heatmap-group"><h3>Étcifrede</h3><table><thead><tr><th aria-hidden="true">−</th>${values.map(value=>`<th scope="col">${value}</th>`).join('')}</tr></thead><tbody>${values.map(minuend=>`<tr><th scope="row">${minuend}</th>${values.map(subtrahend=>singleCell(minuend,subtrahend,subtrahend > minuend)).join('')}</tr>`).join('')}</tbody></table></section>`;
    const onesTable=`<section class="subtraction-heatmap-group"><h3>Ét-mønstre (tocifrede)</h3><table><thead><tr><th aria-hidden="true">−</th>${values.map(value=>`<th scope="col">${value}</th>`).join('')}</tr></thead><tbody>${values.map(ones=>`<tr><th scope="row">X${ones}</th>${values.map(subtrahend=>onesCell(ones,subtrahend)).join('')}</tr>`).join('')}</tbody></table></section>`;
    const singleLearned=[...grouped.entries()].filter(([key,items])=>!key.startsWith('ones:') && drillMastery(items).learned).length;
    const onesLearned=[...grouped.entries()].filter(([key,items])=>key.startsWith('ones:') && drillMastery(items).learned).length;
    const totalLearned=singleLearned + onesLearned;
    return `<section class="subtraction-exercise-heatmap" aria-labelledby="subtraction-heatmap-title"><header><div><span class="eyebrow">Dit minuskort</span><h2 id="subtraction-heatmap-title">Minus uden negative svar</h2></div><div class="subtraction-heatmap-tools">${troubleAction}<strong>${totalLearned}/155</strong></div></header><p>Étcifrede øves enkeltvis. Tocifrede grupperes efter étterne: X5 − 7 dækker 15−7, 25−7, 65−7 osv. Grøn = lært · rød = senest forkert.</p>${troubleAction ? `<div class="subtraction-drill-actions">${troubleAction}<small>Øv kun stykker, der tidligere er besvaret forkert, indtil de er lært.</small></div>` : ""}<div class="subtraction-heatmap-groups">${singleTable}${onesTable}</div></section>`;
  }
  function renderSubtractionDrillComplete() {
    const count=state.sessionCorrect;
    app.innerHTML=`${header()}<div class="page exercise-page"><div class="exercise-head"><button class="btn secondary" data-action="home">← Vælg emne</button><span class="topic-tag">Minus-drill · drillere</span></div><section class="question-card subtraction-drill-complete"><div class="question-top"><span class="question-number">Drillerne er lært</span><div class="expression">✓</div><p class="hint">Du har lært alle de minusstykker, du tidligere har svaret forkert på. Flot trænet!</p></div><div class="answer-area"><button class="btn full" type="button" data-action="stop-subtraction-troubles">Tilbage til alle minusstykker</button><small>${count} korrekte svar i denne træningsrunde</small></div></section></div>`;
  }
  async function mountNegativeNumberLine(task, cycleAnswers) {
    const shell = loading => `${header()}<div class="page exercise-page">
        <div class="exercise-head"><button class="btn secondary" data-action="home">← Vælg emne</button>${exerciseLeaderboardLink(task.topic)}<span class="topic-tag">Negative tal</span></div>
        <section class="question-card negative-line">${loading ? '<p class="seo-loading" data-module-loading>Indlæser tallinjen...</p>' : ""}</section>
        <div class="progress-row" aria-label="Svar i denne runde">${Array.from({length:10}, (_, i) => `<i class="progress-dot ${cycleAnswers[i] === true ? "correct" : cycleAnswers[i] === false ? "wrong" : ""}"></i>`).join("")}</div>
      </div>`;
    if (!moduleApiReady("negatives")) {
      app.innerHTML = shell(true);
      try {
        if (!(await ensureModule("negatives", "exercise"))) return;
      } catch (error) {
        console.error(error);
        app.innerHTML = moduleLoadError("Tallinjen kunne ikke indlæses. Prøv igen.");
        return;
      }
      if (state.view !== "exercise" || state.task !== task) return;
    }
    app.innerHTML = shell(false);
    negativeNumberLine = new NegativeNumberLine(app.querySelector(".negative-line"), task, state.questionNumber, async (value, guideDuration) => {
      const saved = await submitAnswer(String(value), guideDuration);
      if (saved && state.task === task) {
        app.querySelectorAll(".progress-dot")[(state.questionNumber - 1) % 10]?.classList.add(value === task.answer ? "correct" : "wrong");
      }
      return saved;
    });
  }
  function renderExercise() {
    const task = state.task;
    if (MATRIX_DRILL_TOPICS.has(task?.topic)) { renderMatrixDrill(); return; }
    if (task?.topic === "subtractionBorrowing") { renderBorrowingSubtraction(); return; }
    if (task?.topic === "additionColumn") { renderColumnAddition(); return; }
    if (task?.topic === "multiplicationColumn") { renderColumnMultiplication(); return; }
    if (task?.topic === "divisionLollipops") { renderDivisionLollipop(); return; }
    if (task?.topic === "letters") { renderLetterExercise(); return; }
    const cycleStart = Math.floor((state.questionNumber - 1) / 10) * 10;
    const cycleAnswers = state.sessionAnswers.slice(cycleStart, cycleStart + 10);
    if (task.topic === "negatives") {
      void mountNegativeNumberLine(task, cycleAnswers);
      return;
    }
    // Historikken følger den konkrete opgave. Fx vurderes 7 + 2 og 2 + 7 hver for sig.
    const drillAttempts = SPEED_DRILLS.has(task.topic)
      ? practiceResults(state.user).filter(item => item.topic === task.topic && item.problem === task.expression).sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp)).slice(-8)
      : [];
    const masterySeconds = task.topic === "numbers" ? 10 : 5;
    const attemptHistory = drillAttempts.length ? `<aside class="pair-history" aria-label="Historik for denne opgave">${drillAttempts.map(item => {
      const fast = item.correct && recordedTime(item) <= masterySeconds;
      const kind = !item.correct ? "wrong" : fast ? "fast" : "slow";
      const label = !item.correct ? "Forkert besvaret" : fast ? `Korrekt på højst ${masterySeconds} sekunder` : `Korrekt på over ${masterySeconds} sekunder`;
      return `<span class="history-mark ${kind}" role="img" aria-label="${label}" title="${label} · ${recordedTime(item).toFixed(1)} s">${item.correct ? "✓" : "×"}</span>`;
    }).join("")}</aside>` : "";
    const learnedPairs = ["multiplication", "addition"].includes(task.topic)
      ? [...(task.topic === "multiplication" ? multiplicationPairStats(state.user) : additionPairStats(state.user)).entries()]
          .filter(([,items]) => drillMastery(items).learned)
          .map(([key]) => key.split("-").map(Number))
          .sort((left,right) => left[0] - right[0] || left[1] - right[1])
      : [];
    const numberCoins = task.topic === "numbers"
      ? [...numberValueStats(state.user).entries()]
          .map(([key,items]) => ({ number:Number(key), ...numberMastery(items) }))
          .filter(item => item.stage !== "none")
          .sort((a,b)=>a.number-b.number)
      : [];
    const operator = task.topic === "addition" ? "+" : "×";
    const learnedSection = learnedPairs.length || numberCoins.length ? `<section class="learned-pairs" aria-label="Lærte opgaver">
      <h2>Lærte</h2>
      <div class="learned-pair-list">${learnedPairs.map(([a,b]) => `<div class="learned-pair" role="img" aria-label="${a} ${operator === "+" ? "plus" : "gange"} ${b} er lært" title="${a} ${operator} ${b} er lært"><strong aria-hidden="true">✓</strong><span>${a}</span><span>${b}</span></div>`).join("")}${numberCoins.map(({number,stage}) => `<div class="learned-number-coin ${stage}" role="img" aria-label="Tallet ${number} er på en ${stage === "gold" ? "guldmønt" : "sølvmønt"}" title="${stage === "gold" ? "Guld" : "Sølv"}: tallet ${number}"><span aria-hidden="true">${number}</span></div>`).join("")}</div>
    </section>` : "";
    const undefinedKey = task.topic === "basics"
      ? `<button class="key utility impossible" type="button" data-key="undefined">Kan ikke beregnes</button>`
      : "";
    // I Tallene står svarene 1–10 med 0 til sidst, indtil det aktuelle antal er lært.
    // Derefter blandes alle svarmuligheder fra 0 til 10 ved hver ny opgave.
    const learnedNumberTask = task.topic === "numbers" && numberCoins.some(item => item.number === Number(task.answer));
    const keypadNumbers = task.topic === "numbers"
      ? (learnedNumberTask ? shuffle(SMALL_TABLES) : ORDERED_NUMBER_KEYS)
      : [...SINGLE_DIGITS.slice(1), 0];
    const subtractionAnswerPrefix = task.topic === "subtractionDrill" && Number(task.answer) >= 10
      ? String(Math.floor(Number(task.answer) / 10))
      : "";
    const signedKey = task.topic === "numbers" || task.topic === "subtractionDrill"
      ? ""
      : `<button class="key utility" type="button" data-key="minus" aria-label="Minustegn">−</button>`;
    const subtractionModeToggle = task.topic === "subtractionDrill" ? `<fieldset class="subtraction-confirm-mode"><legend>Svarmetode</legend><button class="${state.subtractionConfirmationMode === "enter" ? "active" : ""}" type="button" data-subtraction-mode="enter" aria-pressed="${state.subtractionConfirmationMode === "enter"}">Bekræft med Enter</button><button class="${state.subtractionConfirmationMode === "auto" ? "active" : ""}" type="button" data-subtraction-mode="auto" aria-pressed="${state.subtractionConfirmationMode === "auto"}">Autobekræft</button></fieldset>` : "";
    const subtractionDigitPreview = task.topic === "subtractionDrill" ? `<div class="subtraction-answer-positions" aria-label="Svar opdelt i tier og ener">${subtractionAnswerPrefix ? `<span class="subtraction-fixed-digit"><strong>${subtractionAnswerPrefix}</strong><small>udfyldt</small></span>` : ""}<span class="subtraction-input-digit"><strong id="subtraction-ones-preview">?</strong><small>skriv her</small></span></div>` : "";
    const answerSection = `<form class="answer-area ${task.topic === "subtractionDrill" ? "subtraction-drill-answer-area" : ""}" id="answer-form">
          ${subtractionModeToggle}
          <label class="${task.topic === "subtractionDrill" ? "subtraction-answer-label" : "sr-only"}" for="answer"${task.topic !== "subtractionDrill" && !subtractionAnswerPrefix ? ' data-i18n-key="exercise_answer_label"' : ""}>${task.topic === "subtractionDrill" ? "SKRIV ÉNEREN" : subtractionAnswerPrefix ? `Tiercifret ${subtractionAnswerPrefix} er udfyldt. Skriv enercifret.` : "Dit svar"}</label>
          ${subtractionDigitPreview}
          <input class="answer-input ${task.topic === "subtractionDrill" ? "sr-only" : ""} ${subtractionAnswerPrefix ? "subtraction-prefilled-answer" : ""}" id="answer" name="answer" inputmode="none" autocomplete="off" value="${subtractionAnswerPrefix}" data-fixed-prefix="${subtractionAnswerPrefix}" placeholder="Dit svar" data-i18n-placeholder="exercise_answer_placeholder" readonly>
          <div class="keypad ${task.topic === "subtractionDrill" ? "subtraction-drill-keypad" : ""}" aria-label="Taltastatur" data-i18n-aria-label="exercise_keypad">
            ${keypadNumbers.map(number => `<button class="key" type="button" data-key="${number}">${number}</button>`).join("")}
            ${signedKey}
            <button class="key utility" type="button" data-key="delete">Slet</button>
            ${undefinedKey}
            ${task.topic !== "subtractionDrill" || state.subtractionConfirmationMode === "enter" ? `<button class="key enter" type="button" data-key="enter">Enter</button>` : ""}
          </div>
          <p id="answer-error" class="error" role="alert"></p>
        </form>`;
    const shownAnswer = task.answer === "undefined" ? "Kan ikke beregnes" : task.answer;
    const pairParts = task.topic === "multiplication" ? task.expression.split(" × ") : task.topic === "addition" ? task.expression.split(" + ") : [];
    const correctionOperator = task.topic === "addition" ? "+" : "×";
    const correctionSection = ["multiplication", "addition"].includes(task.topic) && pairParts.length === 2
      ? `<section class="correction-area" role="alert"><p data-i18n-key="exercise_feedback_correct_is">Det korrekte svar er</p><button class="correction-wheel${task.topic === "multiplication" ? " correction-pizza" : ""}" type="button" data-action="continue-after-correction" aria-label="${escapeHtml(pairParts[0])} ${task.topic === "multiplication" ? "gange" : "plus"} ${escapeHtml(pairParts[1])} er ${escapeHtml(shownAnswer)}. Tryk for næste opgave"><strong>${escapeHtml(shownAnswer)}</strong><span class="correction-pair"><span>${escapeHtml(pairParts[0])}</span><i class="correction-operator" aria-hidden="true">${correctionOperator}</i><span>${escapeHtml(pairParts[1])}</span></span></button><small data-i18n-key="exercise_feedback_tap_next">Tryk på svaret for næste opgave</small></section>`
      : `<section class="correction-area" role="alert"><p data-i18n-key="exercise_feedback_correct_is">Det korrekte svar er</p><button class="correction-answer" type="button" data-action="continue-after-correction">${escapeHtml(shownAnswer)}</button><small data-i18n-key="exercise_feedback_tap_next">Tryk på svaret for næste opgave</small></section>`;
    const taskVisual = task.topic === "numbers"
      ? task.countingMode === "hands"
        ? renderCountingHands(task.count)
        : `<div class="counting-field" role="img" aria-label="${task.count ? Array.from({length:task.count},()=>"figur").join(", ") : "Et tomt felt"}">${task.shapes.map((shape,index) => `<span class="count-shape ${shape} color-${index%4}" aria-hidden="true"></span>`).join("")}</div>`
      : task.topic === "basics" && task.fractionNumber
        ? `<div class="expression"><span class="basics-fraction" role="img" aria-label="${task.fractionNumber} divideret med ${task.fractionNumber}"><span aria-hidden="true">${task.fractionNumber}</span><span aria-hidden="true">${task.fractionNumber}</span></span></div>`
        : `<div class="expression">${task.expression}</div>`;
    const luigiPlayground = task.topic === "multiplication" ? `<section class="luigi-playground" aria-label="Luigi Lækkermats pizzakøkken">
      <button class="luigi-surprise" type="button" data-luigi-surprise aria-label="Få Luigi Lækkermat til at jonglere med pizzaerne">
        <span class="luigi-speech" aria-live="polite">Tryk på Luigi!</span>
        <span class="luigi-pizza-pop pizza-one" aria-hidden="true">🍕</span>
        <span class="luigi-pizza-pop pizza-two" aria-hidden="true">🍕</span>
        <span class="luigi-pizza-pop pizza-three" aria-hidden="true">🍕</span>
        <img class="luigi-character" src="assets/figurer/luigi-laekkermat-cutout.webp?v=20260907-no-smykker1" width="1024" height="1536" loading="lazy" decoding="async" alt="Luigi Lækkermat holder pizzaerne 48 delt i 6 og 8 samt 63 delt i 7 og 9">
      </button>
    </section>` : "";
    const additionHeatmap = task.topic === "addition" ? renderAdditionExerciseHeatmap(state.user) : "";
    const subtractionHeatmap = task.topic === "subtractionDrill" ? renderSubtractionDrillHeatmap(state.user) : "";
    const subtractionTroubleFacts = task.topic === "subtractionDrill" ? subtractionDrillTroubleFacts(state.user) : [];
    const subtractionTroubleAction = task.topic !== "subtractionDrill"
      ? ""
      : state.subtractionDrillTroubles
        ? `<button type="button" class="btn secondary subtraction-trouble-action" data-action="stop-subtraction-troubles">Tilbage til alle minusstykker</button>`
        : subtractionTroubleFacts.length
          ? `<button type="button" class="btn subtraction-trouble-action" data-action="practice-subtraction-troubles">Øv drillere (${Math.min(3,subtractionTroubleFacts.length)})</button>`
          : "";

    const subtractionStageIndex=task.topic === "subtractionDrill" && !state.subtractionDrillTroubles
      ? (Number.isInteger(task.subtractionDrillLevel) ? task.subtractionDrillLevel : subtractionDrillLevelIndex(state.user))
      : null;
    const subtractionStage=subtractionStageIndex === null ? null : SUBTRACTION_DRILL_LEVELS[subtractionStageIndex];
    const subtractionStageProgress=subtractionStageIndex !== null && subtractionStageIndex < 2
      ? subtractionDrillLevelProgress(state.user, subtractionStageIndex)
      : null;
    const subtractionStageBadge=subtractionStage
      ? `<div class="subtraction-drill-stage"><strong>Niveau ${subtractionStageIndex + 1} af 3</strong><span>${escapeHtml(subtractionStage.name)}</span>${subtractionStageProgress ? `<small>${subtractionStageProgress.learned}/${subtractionStageProgress.total} lært</small>` : ""}</div>`
      : "";

    const hintIsDefault = !task.hint;
    const hintText = task.hint || "Skriv dit svar nedenfor.";
    app.innerHTML = `${header()}<div class="page exercise-page">
      <div class="exercise-head"><button class="btn secondary" data-action="home" data-i18n-key="exercise_back">← Vælg emne</button>${exerciseLeaderboardLink(task.topic)}${subtractionTroubleAction}<span class="topic-tag">${TOPICS[task.topic].name}${state.subtractionDrillTroubles ? " · drillere" : ""}</span></div>
      ${task.topic === "multiplication" ? '<aside class="guided-multiplication-callout"><div><strong>Gangestykker trin for trin</strong><span>Prøv en opstilling med delprodukter og mente.</span></div><button class="btn secondary" type="button" data-topic="multiplicationColumn">Åbn gangeøvelsen →</button></aside>' : ""}
      <section class="question-card">
        <div class="question-top"><span class="question-number" data-i18n-key="exercise_question_n" data-i18n-arg-n="${state.questionNumber}">Opgave ${state.questionNumber}</span>${subtractionStageBadge}<div class="question-main ${attemptHistory ? "with-history" : ""}">${taskVisual}${attemptHistory}</div><p class="hint"${hintIsDefault ? ' data-i18n-key="exercise_hint_type_below"' : ""}>${escapeHtml(hintText)}</p></div>
        ${state.answered ? correctionSection : answerSection}
      </section>
      <div class="progress-row" aria-label="Svar i denne runde" data-i18n-aria-label="exercise_round_label">${Array.from({length:10},(_,i)=>`<i class="progress-dot ${cycleAnswers[i] === true ? "correct" : cycleAnswers[i] === false ? "wrong" : ""}"></i>`).join("")}</div>
      ${additionHeatmap}
      ${subtractionHeatmap}
      ${luigiPlayground}
      ${learnedSection}
    </div>`;
  }

  function triggerLuigiSurprise(button) {
    const speech = button.querySelector(".luigi-speech");
    if (speech) speech.textContent = LUIGI_SURPRISE_LINES[luigiSurpriseIndex++ % LUIGI_SURPRISE_LINES.length];
    button.classList.remove("celebrating");
    void button.offsetWidth;
    button.classList.add("celebrating");
    if (luigiSurpriseTimer) clearTimeout(luigiSurpriseTimer);
    luigiSurpriseTimer = setTimeout(() => {
      button.classList.remove("celebrating");
      luigiSurpriseTimer = null;
    }, 1100);
  }

  function divisionLollipopKeypad(task) {
    const selected = task.stage === "leading-zero" ? task.leadingAnswer : task.quotientAnswer;
    return `<div class="lollipop-keypad" role="group" aria-label="Taltastatur">
      ${[...TABLE_DRILL_VALUES,0].map(number => `<button class="key ${String(number) === selected ? "selected" : ""}" type="button" data-lollipop-key="${number}" aria-pressed="${String(number) === selected}">${number}</button>`).join("")}
      <button class="key utility lollipop-delete" type="button" data-lollipop-key="delete">Slet</button>
    </div>`;
  }

  function divisionLollipopSteps(task) {
    const labels = task.twoDigit ? ["Første ciffer", "Træk ned", "Svar"] : ["Svar"];
    const currentIndex = task.twoDigit
      ? task.stage === "leading-zero" ? 0 : task.stage === "pull-down" ? 1 : 2
      : 0;
    return `<ol class="lollipop-steps" aria-label="Opgavens trin">${labels.map((label,index) => {
      const status = state.answered
        ? index === labels.length - 1 && task.resultCorrect === false ? "wrong" : "complete"
        : index < currentIndex ? "complete" : index === currentIndex ? "active" : "";
      return `<li class="${status}" ${!state.answered && index === currentIndex ? `aria-current="step"` : ""}><span>${status === "complete" ? "✓" : index + 1}</span><small>${label}</small></li>`;
    }).join("")}</ol>`;
  }

  function divisionLollipopFigure(task) {
    const [firstDigit, secondDigit] = task.twoDigit ? task.digits : [null, task.digits[0]];
    const leadingComplete = task.leadingAnswer === "0";
    const resultClass = state.answered ? task.resultCorrect ? "correct" : "wrong" : "";
    const topLeft = task.twoDigit
      ? task.pulledDown
        ? `<span class="lollipop-source-digit moved" aria-hidden="true">${firstDigit}</span>`
        : `<button class="lollipop-source-digit ${task.stage === "pull-down" ? "ready" : ""}" type="button" data-pull-digit aria-label="Træk ${firstDigit} ned foran ${secondDigit}" aria-grabbed="false" ${task.stage === "pull-down" ? "" : "disabled"}>${firstDigit}</button>`
      : "";
    const topRight = task.twoDigit
      ? `<output class="lollipop-answer-slot ${task.stage === "leading-zero" ? "active" : ""} ${leadingComplete ? "complete" : ""}" aria-label="Det øverste svarfelt">${escapeHtml(task.leadingAnswer)}</output>`
      : `<span aria-hidden="true"></span>`;
    const lowerNumber = task.twoDigit
      ? `<span class="lollipop-combined-number"><span class="lollipop-drop-zone ${task.stage === "pull-down" ? "active" : ""} ${task.pulledDown ? "filled" : ""}" data-drop-digit aria-label="Slip ${firstDigit} her">${task.pulledDown ? firstDigit : ""}</span><span class="lollipop-ones-digit">${secondDigit}</span></span>`
      : `<span class="lollipop-ones-digit">${secondDigit}</span>`;
    const lowerRight = `<output class="lollipop-answer-slot ${task.stage === "quotient" && !state.answered ? "active" : ""} ${resultClass}" aria-label="Det nederste svarfelt">${escapeHtml(task.quotientAnswer)}</output>`;
    return `<div class="division-lollipop-figure ${task.twoDigit ? "two-digit" : "single-digit"}" role="group" aria-label="${task.dividend} divideret med ${task.divisor} vist som divisions-slikkepind">
      <div class="lollipop-divisor">${task.divisor}</div>
      <span class="lollipop-stick" aria-hidden="true"></span>
      <div class="lollipop-work">
        <div class="lollipop-work-row"><span class="lollipop-left">${topLeft}</span><span aria-hidden="true"></span><span class="lollipop-right">${topRight}</span></div>
        <div class="lollipop-work-row"><span class="lollipop-left">${lowerNumber}</span><span aria-hidden="true"></span><span class="lollipop-right">${lowerRight}</span></div>
      </div>
    </div>`;
  }

  function divisionLollipopInstruction(task) {
    if (state.answered && task.resultCorrect) return `<div class="lollipop-message success"><strong>Hele slikkepinden er rigtig!</strong><span>${task.dividend} ÷ ${task.divisor} = ${task.quotient}</span></div>`;
    if (state.answered) return `<div class="lollipop-message correction" role="alert"><strong>Ikke helt.</strong><span>${task.divisor} × ${task.quotient} = ${task.dividend}, så det nederste felt skulle være ${task.quotient}.</span><button class="btn secondary full" type="button" data-action="next-division-lollipop">Næste slikkepind</button></div>`;
    if (task.stage === "leading-zero") return `<div class="lollipop-prompt"><span class="eyebrow">Trin 1</span><h2>Hvor mange gange går ${task.divisor} op i ${task.digits[0]}?</h2><p>Skriv svaret i det øverste felt.</p>${divisionLollipopKeypad(task)}</div>`;
    if (task.stage === "pull-down") return `<div class="lollipop-prompt"><span class="eyebrow">Trin 2</span><h2>Træk ${task.digits[0]} ned foran ${task.digits[1]}</h2><p>Tag fat i ${task.digits[0]}-tallet på slikkepinden, og slip det i det stiplede felt.</p><div class="lollipop-drag-cue" aria-hidden="true"><strong>${task.digits[0]}</strong><span>↓</span><strong>${task.digits[0]}${task.digits[1]}</strong></div></div>`;
    const prompt = `<div class="lollipop-prompt"><span class="eyebrow">${task.twoDigit ? "Trin 3" : "Division"}</span><h2>Hvor mange gange går ${task.divisor} op i ${task.dividend}?</h2><p>Skriv svaret i ${task.twoDigit ? "det nederste" : "feltet"}.</p>${divisionLollipopKeypad(task)}<form id="division-lollipop-form"><input type="hidden" name="answer" value="${escapeHtml(task.quotientAnswer)}"><button class="btn full lollipop-finish" type="submit" ${task.quotientAnswer === "" ? "disabled" : ""}>Færdig!</button></form></div>`;
    return prompt;
  }

  function luigiCalculationPizza(task) {
    return `<section class="luigi-pizza-reward" aria-labelledby="luigi-pizza-title">
      <div class="luigi-pizza-copy"><span class="eyebrow">Belønning låst op</span><h2 id="luigi-pizza-title">Luigis regnepizza</h2><p>Øverst står hele pizzaen. Nederst står de to tal, der kan ganges sammen til den.</p><button class="btn" type="button" data-action="next-division-lollipop">Næste slikkepind →</button></div>
      <div class="calculation-pizza pizza-variant-${task.pizzaVariant}" role="img" aria-label="Regnepizza med ${task.dividend} øverst, ${task.divisor} nederst til venstre og ${task.quotient} nederst til højre">
        <strong class="pizza-value pizza-value-top">${task.dividend}</strong>
        <strong class="pizza-value pizza-value-left">${task.divisor}</strong>
        <strong class="pizza-value pizza-value-right">${task.quotient}</strong>
      </div>
    </section>`;
  }

  function renderDivisionLollipop() {
    const task = state.task;
    const cycleStart = Math.floor((state.questionNumber - 1) / 10) * 10;
    const cycleAnswers = state.sessionAnswers.slice(cycleStart, cycleStart + 10);
    app.innerHTML = `${header()}<div class="page division-lollipop-page">
      <div class="exercise-head"><button class="btn secondary" data-action="home">← Vælg emne</button>${exerciseLeaderboardLink(task.topic)}<span class="topic-tag">${TOPICS[task.topic].name}</span></div>
      <section class="division-lollipop-card">
        <div class="lollipop-card-head"><span class="question-number">Opgave ${state.questionNumber}</span><strong>${task.dividend} ÷ ${task.divisor}</strong></div>
        <div class="division-lollipop-layout">
          <div class="lollipop-board">${divisionLollipopFigure(task)}</div>
          <div class="lollipop-controls">${divisionLollipopSteps(task)}${divisionLollipopInstruction(task)}<p id="lollipop-error" class="lollipop-error" role="alert">${escapeHtml(task.stepError || "")}</p></div>
        </div>
      </section>
      <div class="progress-row" aria-label="Svar i denne runde">${Array.from({length:10},(_,i)=>`<i class="progress-dot ${cycleAnswers[i] === true ? "correct" : cycleAnswers[i] === false ? "wrong" : ""}"></i>`).join("")}</div>
      ${state.answered && task.resultCorrect ? luigiCalculationPizza(task) : ""}
    </div>`;
  }

  function handleDivisionLollipopKey(key) {
    const task = state.task;
    if (!task || task.topic !== "divisionLollipops" || state.answered || task.stage === "pull-down") return;
    task.stepError="";
    if (key === "delete") {
      if (task.stage === "leading-zero") task.leadingAnswer="";
      else task.quotientAnswer="";
      renderDivisionLollipop();
      return;
    }
    if (!/^\d$/.test(key)) return;
    if (task.stage === "leading-zero") {
      if (key !== "0") {
        task.stepError=`${task.divisor} går ikke op i ${task.digits[0]}. Prøv igen.`;
        renderDivisionLollipop();
        return;
      }
      task.leadingAnswer="0";
      task.stage="pull-down";
      renderDivisionLollipop();
      return;
    }
    task.quotientAnswer=key;
    renderDivisionLollipop();
  }

  function completeDivisionLollipopPull() {
    const task = state.task;
    if (!task || task.topic !== "divisionLollipops" || state.answered || task.stage !== "pull-down") return;
    task.pulledDown=true;
    task.stage="quotient";
    task.stepError="";
    renderDivisionLollipop();
  }

  function positionDivisionLollipopGhost(event) {
    if (!divisionLollipopDrag?.ghost) return;
    divisionLollipopDrag.ghost.style.left=`${event.clientX - divisionLollipopDrag.width / 2}px`;
    divisionLollipopDrag.ghost.style.top=`${event.clientY - divisionLollipopDrag.height / 2}px`;
  }

  function beginDivisionLollipopDrag(event, source) {
    if (event.button !== undefined && event.button !== 0) return;
    const task=state.task;
    if (!task || task.topic !== "divisionLollipops" || state.answered || task.stage !== "pull-down") return;
    event.preventDefault();
    const rect=source.getBoundingClientRect();
    const ghost=source.cloneNode(true);
    ghost.removeAttribute("data-pull-digit");
    ghost.removeAttribute("disabled");
    ghost.setAttribute("aria-hidden","true");
    ghost.tabIndex=-1;
    ghost.className="lollipop-drag-ghost";
    ghost.style.width=`${rect.width}px`;
    ghost.style.height=`${rect.height}px`;
    document.body.appendChild(ghost);
    source.classList.add("dragging");
    source.setAttribute("aria-grabbed","true");
    try { source.setPointerCapture(event.pointerId); } catch { /* Pointer capture er kun ekstra robusthed. */ }
    divisionLollipopDrag={pointerId:event.pointerId,source,ghost,width:rect.width,height:rect.height,moved:false};
    positionDivisionLollipopGhost(event);
  }

  function moveDivisionLollipopDrag(event) {
    if (!divisionLollipopDrag || event.pointerId !== divisionLollipopDrag.pointerId) return;
    event.preventDefault();
    divisionLollipopDrag.moved=true;
    positionDivisionLollipopGhost(event);
  }

  function clearDivisionLollipopDrag() {
    if (!divisionLollipopDrag) return;
    const {source,ghost,pointerId}=divisionLollipopDrag;
    source?.classList.remove("dragging");
    source?.setAttribute("aria-grabbed","false");
    try { if (source?.hasPointerCapture(pointerId)) source.releasePointerCapture(pointerId); } catch { /* Kilden kan være fjernet ved en ny visning. */ }
    ghost?.remove();
    divisionLollipopDrag=null;
  }

  function finishDivisionLollipopDrag(event, cancelled = false) {
    if (!divisionLollipopDrag || event.pointerId !== divisionLollipopDrag.pointerId) return;
    const task=state.task;
    const dropZone=document.querySelector("[data-drop-digit]");
    const rect=dropZone?.getBoundingClientRect();
    const dropped=!cancelled && rect && event.clientX >= rect.left - 16 && event.clientX <= rect.right + 16 && event.clientY >= rect.top - 16 && event.clientY <= rect.bottom + 16;
    clearDivisionLollipopDrag();
    if (dropped) { completeDivisionLollipopPull(); return; }
    if (!cancelled && task?.topic === "divisionLollipops" && task.stage === "pull-down") {
      task.stepError=`Slip ${task.digits[0]} i feltet foran ${task.digits[1]}.`;
      renderDivisionLollipop();
    }
  }

  async function submitDivisionLollipop() {
    const task=state.task;
    if (!task || task.topic !== "divisionLollipops" || state.answered || task.stage !== "quotient") return;
    if (task.quotientAnswer === "") { task.stepError="Skriv et svar først."; renderDivisionLollipop(); return; }
    const correct=MathModules.divisionLollipops.evaluate(task.quotientAnswer,task);
    const responseTime=Math.max(.1,(Date.now()-state.taskStartedAt)/1000);
    const result={topic:task.topic,problem:task.expression,answer:Number(task.quotientAnswer),correctAnswer:task.answer,correct,responseTime:+responseTime.toFixed(2),timestamp:new Date().toISOString(),divisionDividend:task.dividend,divisionKnownDivisor:task.divisor,divisionQuotient:task.quotient,divisionMethod:"lollipop",divisionPulledDown:task.pulledDown};
    state.answered=true;
    task.resultCorrect=correct;
    task.stepError="";
    state.sessionAnswers.push(correct);
    if (correct) state.sessionCorrect++;
    state.user.results.push(result);
    try {
      if (usingCentralDatabase && !isGuest()) result.remoteId=await appendCurrentPracticeResult(result);
      else await save();
    } catch (error) {
      state.user.results.pop();
      state.sessionAnswers.pop();
      if (correct) state.sessionCorrect--;
      state.answered=false;
      task.resultCorrect=null;
      task.stepError="Svaret kunne ikke gemmes. Kontrollér forbindelsen og prøv igen.";
      console.error(error);
    }
    renderDivisionLollipop();
  }

  function borrowingSubtractionSteps(task) {
    const labels = ["Se på enerne", "Lån en tier", "Regn enerne", "Regn tierne"];
    const stageIndex = { "ones-check":0, borrow:1, "ones-answer":2, "tens-answer":3 }[task.stage] ?? 3;
    return `<ol class="subtraction-steps" aria-label="Opgavens trin">${labels.map((label,index) => {
      const status = state.answered || index < stageIndex ? "complete" : index === stageIndex ? "active" : "";
      return `<li class="${status}" ${!state.answered && index === stageIndex ? `aria-current="step"` : ""}><span>${status === "complete" ? "✓" : index + 1}</span><small>${label}</small></li>`;
    }).join("")}</ol>`;
  }

  function borrowingSubtractionKeypad(task) {
    const selected = task.stage === "ones-answer" ? task.onesAnswer : task.tensAnswer;
    return `<div class="subtraction-keypad" role="group" aria-label="Taltastatur">
      ${[...TABLE_DRILL_VALUES,0].map(number => `<button class="key ${String(number) === selected ? "selected" : ""}" type="button" data-subtraction-key="${number}" aria-pressed="${String(number) === selected}">${number}</button>`).join("")}
    </div>`;
  }

  function borrowingSubtractionColumn(task) {
    const sourceReady = task.stage === "borrow" && !task.borrowed && !state.answered;
    const shownTens = task.borrowed ? task.borrowedMinuendTens : task.minuendTens;
    const minuendTens = sourceReady
      ? `<button class="subtraction-tens-source ready" type="button" data-borrow-ten aria-label="Tag en tier fra ${task.minuendTens} og flyt den over til ${task.minuendOnes}" aria-grabbed="false"><strong>${shownTens}</strong><small>10'er</small></button>`
      : `<span class="subtraction-column-digit ${task.borrowed ? "changed" : ""}">${shownTens}</span>`;
    const borrowDrop = task.borrowed
      ? `<span></span>`
      : `<span class="subtraction-borrow-mark ${sourceReady ? "active" : ""}" data-borrow-drop aria-label="Slip 10'eren her"></span>`;
    const minuendOnes = `<span class="subtraction-ones-group ${task.borrowed ? "borrowed" : ""} ${task.stage === "ones-answer" ? "show-eleven-guide" : ""}" aria-label="${task.borrowed ? task.borrowedOnes : task.minuendOnes}">
      ${task.borrowed ? `<span class="subtraction-borrow-mark complete" aria-hidden="true">1</span>` : ""}
      <span class="subtraction-column-digit" aria-hidden="true">${task.minuendOnes}</span>
    </span>`;
    const tensResult = task.tensAnswer === "" ? "" : task.tensAnswer;
    const onesResult = task.onesAnswer === "" ? "" : task.onesAnswer;
    return `<div class="column-subtraction" role="group" aria-label="${task.minuend} minus ${task.subtrahend} stillet op under hinanden">
      <div class="subtraction-borrow-row" aria-hidden="true"><span></span><span></span>${borrowDrop}</div>
      <div class="subtraction-number-row subtraction-minuend-row"><span></span>${minuendTens}${minuendOnes}</div>
      <div class="subtraction-number-row subtraction-subtrahend-row"><span class="subtraction-sign">−</span><span class="subtraction-column-digit">${task.subtrahendTens}</span><span class="subtraction-column-digit">${task.subtrahendOnes}</span></div>
      <span class="subtraction-rule" aria-hidden="true"></span>
      <div class="subtraction-number-row subtraction-result-row"><span></span><output class="subtraction-answer-slot ${task.stage === "tens-answer" && !state.answered ? "active" : ""} ${state.answered ? "correct" : ""}" aria-label="Svar på tiernes plads">${tensResult}</output><output class="subtraction-answer-slot ${task.stage === "ones-answer" ? "active" : ""} ${onesResult !== "" ? "complete" : ""}" aria-label="Svar på enernes plads">${onesResult}</output></div>
    </div>`;
  }

  function borrowingSubtractionInstruction(task) {
    if (state.answered) {
      const detail = task.mistakes ? `Du rettede ${task.mistakes} ${task.mistakes === 1 ? "trin" : "trin"} undervejs.` : "Alle trin var rigtige.";
      return `<div class="subtraction-message success"><strong>Opgaven er løst!</strong><span>${task.minuend} − ${task.subtrahend} = ${task.answer}</span><small>${detail}</small><button class="btn full" type="button" data-action="next-subtraction">Næste opgave →</button></div>`;
    }
    if (task.stage === "ones-check") return `<div class="subtraction-prompt"><span class="eyebrow">Trin 1</span><h2>Hvad er ${task.minuendOnes} minus ${task.subtrahendOnes}?</h2><p>Kan du trække ${task.subtrahendOnes} fra ${task.minuendOnes} i ener-kolonnen?</p><button class="btn full subtraction-cannot" type="button" data-action="subtraction-cannot">Det kan man ikke</button></div>`;
    if (task.stage === "borrow") return `<div class="subtraction-prompt"><span class="eyebrow">Trin 2</span><h2>Så må man låne!</h2><small class="subtraction-borrow-subtitle">(Lån en 10'er)</small><p>Tag fat i ${task.minuendTens}-tallet. Træk en 10'er skråt over ${task.minuendOnes}-tallet.</p><div class="subtraction-drag-cue" aria-hidden="true"><strong>10</strong><span>↗</span><strong>${task.borrowedOnes}</strong></div></div>`;
    if (task.stage === "ones-answer") return `<div class="subtraction-prompt"><span class="eyebrow">Trin 3</span><h2>Hvad er ${task.borrowedOnes} minus ${task.subtrahendOnes}?</h2><p>Skriv svaret på enernes plads.</p>${borrowingSubtractionKeypad(task)}</div>`;
    return `<div class="subtraction-prompt"><span class="eyebrow">Trin 4</span><h2>Hvad er ${task.borrowedMinuendTens} minus ${task.subtrahendTens}?</h2><p>Skriv svaret på tiernes plads.</p>${borrowingSubtractionKeypad(task)}</div>`;
  }

  function renderBorrowingSubtraction() {
    const task=state.task;
    const cycleStart=Math.floor((state.questionNumber - 1) / 10) * 10;
    const cycleAnswers=state.sessionAnswers.slice(cycleStart, cycleStart + 10);
    app.innerHTML = `${header()}<div class="page subtraction-page">
      <div class="exercise-head"><button class="btn secondary" data-action="home">← Vælg emne</button>${exerciseLeaderboardLink(task.topic)}<span class="topic-tag">${TOPICS[task.topic].name}</span></div>
      <section class="subtraction-card">
        <div class="subtraction-card-head"><span class="question-number">Opgave ${state.questionNumber}</span><strong>${task.minuend} − ${task.subtrahend}</strong></div>
        <div class="subtraction-layout">
          <div class="subtraction-board">${borrowingSubtractionColumn(task)}</div>
          <div class="subtraction-controls">${borrowingSubtractionSteps(task)}${borrowingSubtractionInstruction(task)}<p class="subtraction-error" role="alert">${escapeHtml(task.stepError || "")}</p></div>
        </div>
      </section>
      <div class="progress-row" aria-label="Svar i denne runde">${Array.from({length:10},(_,i)=>`<i class="progress-dot ${cycleAnswers[i] === true ? "correct" : cycleAnswers[i] === false ? "wrong" : ""}"></i>`).join("")}</div>
    </div>`;
  }

  function startBorrowingSubtraction() {
    const task=state.task;
    if (!task || task.topic !== "subtractionBorrowing" || state.answered || task.stage !== "ones-check") return;
    task.stage="borrow";
    task.stepError="";
    renderBorrowingSubtraction();
  }

  function completeBorrowingSubtractionBorrow() {
    const task=state.task;
    if (!task || task.topic !== "subtractionBorrowing" || state.answered || task.stage !== "borrow") return;
    task.borrowed=true;
    task.stage="ones-answer";
    task.stepError="";
    renderBorrowingSubtraction();
  }

  async function completeBorrowingSubtraction() {
    const task=state.task;
    if (!task || task.topic !== "subtractionBorrowing" || state.answered || task.stage !== "tens-answer") return;
    const correct=task.mistakes === 0;
    const responseTime=Math.max(.1,(Date.now()-state.taskStartedAt)/1000);
    const result={topic:task.topic,problem:task.expression,answer:task.answer,correctAnswer:task.answer,correct,responseTime:+responseTime.toFixed(2),timestamp:new Date().toISOString(),subtractionMethod:"borrowing",subtractionBorrowed:true,subtractionMistakes:task.mistakes};
    state.answered=true;
    state.sessionAnswers.push(correct);
    if (correct) state.sessionCorrect++;
    state.user.results.push(result);
    try {
      if (usingCentralDatabase && !isGuest()) result.remoteId=await appendCurrentPracticeResult(result);
      else await save();
    } catch (error) {
      state.user.results.pop();
      state.sessionAnswers.pop();
      if (correct) state.sessionCorrect--;
      state.answered=false;
      task.stepError="Opgaven kunne ikke gemmes. Kontrollér forbindelsen og prøv igen.";
      console.error(error);
    }
    renderBorrowingSubtraction();
  }

  async function handleBorrowingSubtractionKey(key) {
    const task=state.task;
    if (!task || task.topic !== "subtractionBorrowing" || state.answered || !["ones-answer","tens-answer"].includes(task.stage) || !/^\d$/.test(key)) return;
    const isOnes=task.stage === "ones-answer";
    const expected=isOnes ? task.borrowedOnes - task.subtrahendOnes : task.borrowedMinuendTens - task.subtrahendTens;
    if (Number(key) !== expected) {
      task.mistakes++;
      task.stepError=`${key} passer ikke. Prøv ${isOnes ? "enerne" : "tierne"} igen.`;
      renderBorrowingSubtraction();
      return;
    }
    task.stepError="";
    if (isOnes) {
      task.onesAnswer=key;
      task.stage="tens-answer";
      renderBorrowingSubtraction();
      return;
    }
    task.tensAnswer=key;
    await completeBorrowingSubtraction();
  }

  function positionBorrowingSubtractionGhost(event) {
    if (!borrowingSubtractionDrag?.ghost) return;
    borrowingSubtractionDrag.ghost.style.left=`${event.clientX - borrowingSubtractionDrag.width / 2}px`;
    borrowingSubtractionDrag.ghost.style.top=`${event.clientY - borrowingSubtractionDrag.height / 2}px`;
  }

  function beginBorrowingSubtractionDrag(event, source) {
    if (event.button !== undefined && event.button !== 0) return;
    const task=state.task;
    if (!task || task.topic !== "subtractionBorrowing" || state.answered || task.stage !== "borrow") return;
    event.preventDefault();
    const ghost=document.createElement("span");
    ghost.className="subtraction-borrow-ghost";
    ghost.textContent="10";
    ghost.setAttribute("aria-hidden","true");
    document.body.appendChild(ghost);
    source.classList.add("dragging");
    source.setAttribute("aria-grabbed","true");
    try { source.setPointerCapture(event.pointerId); } catch { /* Pointer capture er kun ekstra robusthed. */ }
    borrowingSubtractionDrag={pointerId:event.pointerId,source,ghost,width:76,height:62};
    positionBorrowingSubtractionGhost(event);
  }

  function moveBorrowingSubtractionDrag(event) {
    if (!borrowingSubtractionDrag || event.pointerId !== borrowingSubtractionDrag.pointerId) return;
    event.preventDefault();
    positionBorrowingSubtractionGhost(event);
  }

  function clearBorrowingSubtractionDrag() {
    if (!borrowingSubtractionDrag) return;
    const {source,ghost,pointerId}=borrowingSubtractionDrag;
    source?.classList.remove("dragging");
    source?.setAttribute("aria-grabbed","false");
    try { if (source?.hasPointerCapture(pointerId)) source.releasePointerCapture(pointerId); } catch { /* Kilden kan være fjernet ved en ny visning. */ }
    ghost?.remove();
    borrowingSubtractionDrag=null;
  }

  function finishBorrowingSubtractionDrag(event, cancelled = false) {
    if (!borrowingSubtractionDrag || event.pointerId !== borrowingSubtractionDrag.pointerId) return;
    const task=state.task;
    const dropZone=document.querySelector("[data-borrow-drop]");
    const rect=dropZone?.getBoundingClientRect();
    const dropped=!cancelled && rect && event.clientX >= rect.left - 22 && event.clientX <= rect.right + 22 && event.clientY >= rect.top - 22 && event.clientY <= rect.bottom + 22;
    clearBorrowingSubtractionDrag();
    if (dropped) { completeBorrowingSubtractionBorrow(); return; }
    if (!cancelled && task?.topic === "subtractionBorrowing" && task.stage === "borrow") {
      task.stepError=`Slip 10'eren skråt over ${task.minuendOnes}-tallet.`;
      renderBorrowingSubtraction();
    }
  }

  function renderLetterExercise() {
    const task = state.task;
    const cycleStart = Math.floor((state.questionNumber - 1) / 10) * 10;
    const cycleAnswers = state.sessionAnswers.slice(cycleStart, cycleStart + 10);
    const phase=task.phase || "learn";
    const learn=`<div class="letter-pair-intro"><strong>${escapeHtml(task.target.letter)}</strong><div><img src="${task.target.image}" alt="${escapeHtml(task.target.word)}"><span>${escapeHtml(task.target.word)}</span></div></div><p class="letter-instruction">${escapeHtml(task.target.letter)} som i ${escapeHtml(task.target.word)}</p><audio id="letter-learning-audio" src="${task.target.audio}" preload="auto"></audio><div class="letter-learning-actions"><button class="btn secondary letter-audio-replay" type="button" data-letter-audio aria-label="Hør ${escapeHtml(task.target.letter)} som i ${escapeHtml(task.target.word)} igen"><span aria-hidden="true">🔊</span> Hør igen</button><button class="btn letter-continue" type="button" data-letter-continue>Prøv selv →</button></div>`;
    const images=`<div class="letter-prompt"><strong>${escapeHtml(task.target.letter)}</strong><p>Hvilket billede begynder med ${escapeHtml(task.target.letter)}?</p></div><div class="letter-choice-grid" role="group">${task.choices.map(item => `<button class="letter-picture-button" type="button" data-letter-answer="${item.letter}" aria-label="${escapeHtml(item.word)}"><img src="${item.image}" alt="${escapeHtml(item.word)}"></button>`).join("")}</div>`;
    const letters=`<div class="letter-prompt letter-image-prompt"><div><img src="${task.target.image}" alt="Billede til bogstavøvelsen"></div></div><div class="letter-choice-grid letter-key-grid" role="group" aria-label="Vælg det rigtige bogstav">${task.letterChoices.map(item => `<button class="letter-key-button" type="button" data-letter-answer="${item.letter}">${escapeHtml(item.letter)}</button>`).join("")}</div>`;
    app.innerHTML = `${header()}<div class="page exercise-page letter-learning-page">
      <div class="exercise-head"><button class="btn secondary" data-action="home">← Vælg emne</button>${exerciseLeaderboardLink("letters")}<span class="topic-tag">Bogstavlæring</span></div>
      <section class="letter-learning-card">
        <span class="question-number letter-step">Bogstav ${state.questionNumber} · trin ${phase === "learn" ? 1 : phase === "image-choice" ? 2 : 3} af 3</span>
        ${phase === "learn" ? learn : phase === "image-choice" ? images : letters}
        <p id="letter-error" class="error letter-error" role="alert"></p>
      </section>
      <div class="progress-row" aria-label="Svar i denne runde">${Array.from({length:10},(_,i)=>`<i class="progress-dot ${cycleAnswers[i] === true ? "correct" : cycleAnswers[i] === false ? "wrong" : ""}"></i>`).join("")}</div>
    </div>`;
    if (phase === "learn") requestAnimationFrame(playLetterLearningAudio);
  }
  function stopLetterLearningAudio() {
    if (!activeLetterAudio) return;
    activeLetterAudio.pause();
    activeLetterAudio.currentTime=0;
    activeLetterAudio=null;
  }
  function playLetterLearningAudio() {
    const audio=document.getElementById("letter-learning-audio");
    if (!audio) return;
    if (activeLetterAudio && activeLetterAudio !== audio) stopLetterLearningAudio();
    activeLetterAudio=audio;
    audio.currentTime=0;
    audio.play().catch(() => {
      document.querySelector("[data-letter-audio]")?.classList.add("needs-tap");
    });
    audio.addEventListener("ended", () => { if (activeLetterAudio === audio) activeLetterAudio=null; }, {once:true});
  }
  function persistLetterResult(result) {
    if (!usingCentralDatabase) {
      save().catch(error => console.error("Bogstavsvaret kunne ikke gemmes lokalt", error));
      return;
    }
    // Gem i baggrunden, så en langsom netværksanmodning aldrig låser næste opgave.
    appendCurrentPracticeResult( result)
      .then(remoteId => { result.remoteId=remoteId; })
      .catch(error => console.error("Bogstavsvaret kunne ikke gemmes", error));
  }
  function submitLetterAnswer(answer) {
    if (state.answered || state.task?.topic !== "letters" || state.task.phase === "learn") return;
    state.answered=true;
    const task=state.task;
    const correct=MathModules.letters.evaluate(answer,task);
    const responseTime=Math.max(.1,(Date.now()-state.taskStartedAt)/1000);
    state.sessionAnswers.push(correct); if (correct) state.sessionCorrect++;
    const choice=LETTER_ITEMS.find(item=>item.letter===answer);
    const imagePhase=task.phase === "image-choice";
    const result={topic:"letters",problem:imagePhase ? `${task.expression} som startlyd` : `${task.target.word} begynder med`,answer:imagePhase ? choice?.word || answer : answer,correctAnswer:imagePhase ? task.target.word : task.target.letter,correct,responseTime:+responseTime.toFixed(2),timestamp:new Date().toISOString()};
    state.user.results.push(result);
    const choiceButtons=[...document.querySelectorAll("[data-letter-answer]")];
    const pressed=choiceButtons.find(button=>button.dataset.letterAnswer===answer);
    if (pressed) pressed.classList.add(correct ? "correct" : "wrong");

    // Gem i baggrunden; fremdriften må aldrig afhænge af netværket.
    try { persistLetterResult(result); }
    catch (error) { console.error("Bogstavsvaret kunne ikke sættes til lagring", error); }
    if (!correct) {
      window.setTimeout(()=>{ if (pressed) pressed.classList.remove("wrong"); state.answered=false; },520);
      return;
    }
    choiceButtons.forEach(button=>{ button.disabled=true; });
    window.setTimeout(() => {
      try {
        if (task.phase === "image-choice") { task.phase="letter-choice"; state.taskStartedAt=Date.now(); state.answered=false; renderLetterExercise(); }
        else { state.questionNumber++; newTask(); }
      }
      catch (error) {
        state.answered=false;
        const message=document.getElementById("letter-error");
        if (message) message.textContent="Næste opgave kunne ikke indlæses. Prøv igen.";
        console.error("Næste bogstavopgave kunne ikke genereres", error);
      }
    },320);
  }
  async function renderMatrixDrill() {
    const drill = state.matrixDrill;
    if (!drill) { startMatrixDrill(MATRIX_DRILL_TOPICS.has(state.selectedTopic) ? state.selectedTopic : "tableDrill"); return; }
    const isDivision = drill.topic === "divisionDrill";
    const task = state.task;
    const activeRow = isDivision ? task?.gridRow : task?.row;
    const activeColumn = isDivision ? task?.gridColumn : task?.column;
    const elapsed = (drill.completedAt || Date.now()) - drill.startedAt;
    const completedInRound = Object.keys(drill.roundResults).length;
    const troublePairs = Object.entries(drill.roundResults)
      .filter(([,attempt]) => !attempt.correct || attempt.responseTime >= 4)
      .map(([key]) => matrixDrillPairFromKey(drill,key))
      .filter(Boolean);
    const previousTroublePairs = !isDivision && !drill.troubleRound
      ? previousTableDrillTroublePairs(state.user,drill.sessionId)
      : [];
    const previousTroubleButton = previousTroublePairs.length
      ? `<button class="btn compact" type="button" data-action="practice-previous-table-troubles">Øv tidligere drillere (${previousTroublePairs.length})</button>`
      : "";
    const unresolvedHistoricalPairs = !isDivision && drill.troubleRound
      ? previousTableDrillTroublePairs(state.user)
      : [];
    const unresolvedHistoricalKeys = new Set(unresolvedHistoricalPairs.map(pair => matrixDrillPairKey("tableDrill",pair)));
    const placementAt = (row,column) => isDivision ? drill.layout.find(pair => pair.gridRow === row && pair.gridColumn === column) : { row, column };
    const columnHeading = column => {
      if (!isDivision) return column;
      if (column !== activeColumn || !task) return "";
      return task.unknownAxis === "column" ? `<span id="matrix-drill-axis-answer" class="division-axis-question">?</span>` : task.knownFactor;
    };
    const rowHeading = row => {
      if (!isDivision) return row;
      if (row !== activeRow || !task) return "";
      return task.unknownAxis === "row" ? `<span id="matrix-drill-axis-answer" class="division-axis-question">?</span>` : task.knownFactor;
    };
    const grid = `<table class="table-drill-grid ${isDivision ? "division-drill-grid" : ""}" aria-label="${isDivision ? "Division med produkter fra 1–9-tabellen" : "Gangetabel fra 1 til 9"}">
      <thead><tr><th aria-hidden="true">${isDivision ? "÷" : ""}</th>${TABLE_DRILL_VALUES.map(column => `<th class="${column === activeColumn ? "active-axis" : ""}" scope="col">${columnHeading(column)}</th>`).join("")}</tr></thead>
      <tbody>${TABLE_DRILL_VALUES.map(row => `<tr><th class="${row === activeRow ? "active-axis" : ""}" scope="row">${rowHeading(row)}</th>${TABLE_DRILL_VALUES.map(column => {
        const pair=placementAt(row,column), key=matrixDrillPairKey(drill.topic,pair), attempt=drill.cells[key], active=row===activeRow && column===activeColumn;
        const historicalTrouble=Boolean(drill.previousTroubleRound && unresolvedHistoricalKeys.has(key));
        const historicalLearned=Boolean(drill.previousTroubleRound && !historicalTrouble);
        const solved=Boolean(attempt) || historicalLearned;
        const classes=[row===activeRow?"active-row":"",column===activeColumn?"active-column":"",solved?"solved timed":"",attempt && !attempt.correct?"wrong":"",historicalTrouble?"historical-trouble":"",historicalLearned?"historical-learned":"",active?"active-cell":""].filter(Boolean).join(" ");
        const shownValue=isDivision ? pair.dividend : row * column;
        const contents=isDivision
          ? `<strong>${shownValue}</strong>${attempt && !attempt.correct ? `<i aria-hidden="true">×</i>` : ""}`
          : active ? `<span>${row}×${column}</span><strong id="matrix-drill-cell-answer"></strong>` : historicalLearned ? `<strong>${shownValue}</strong>` : attempt ? `<strong>${shownValue}</strong>${attempt.correct ? "" : `<i aria-hidden="true">×</i>`}` : "";
        const timing=attempt ? `${attempt.correct ? "korrekt" : "forkert"} på ${attempt.responseTime.toFixed(1)} sekunder` : historicalLearned ? "lært" : historicalTrouble ? "driller" : "";
        const taskLabel=isDivision ? `${pair.dividend} divideret med ${pair.knownFactor} er ${pair.quotient}` : `${row} gange ${column} er ${shownValue}`;
        const cellStyle=historicalLearned ? "--cell-color:hsl(138 55% 72%)" : solved && !historicalTrouble ? matrixDrillCellStyle(attempt) : "";
        return `<td class="${classes}" ${cellStyle ? `style="${cellStyle}"` : ""} aria-label="${taskLabel}${timing ? `, ${timing}` : active ? ", aktiv opgave" : ""}">${contents}</td>`;
      }).join("")}</tr>`).join("")}</tbody>
    </table>`;
    const drillName=TOPICS[drill.topic].name;
    const troubleAction=isDivision ? "practice-division-troubles" : "practice-table-troubles";
    const restartAction=isDivision ? "restart-division-drill" : "restart-table-drill";
    const completionTroublePairs = !isDivision && drill.troubleRound
      ? unresolvedHistoricalPairs
      : troublePairs;
    const completionTroubleCopy = !isDivision && drill.troubleRound
      ? "Hvert stykke skal besvares korrekt på under 4 sekunder fem gange i træk."
      : "Øv dem, der var forkerte eller tog 4 sekunder eller mere.";
    const troubleButtonLabel = !isDivision && drill.troubleRound ? "Øv drillerne igen" : "Øv drillerne";
    const answerPanel = drill.completedAt
      ? `<section class="table-drill-complete"><span class="complete-mark">${completionTroublePairs.length ? "↻" : "✓"}</span><h2>${completionTroublePairs.length ? `${completionTroublePairs.length} ${completionTroublePairs.length === 1 ? "driller" : "drillere"}` : "Alle sidder hurtigt!"}</h2><p>${completionTroublePairs.length ? completionTroubleCopy : "Alle blev besvaret korrekt på under 4 sekunder fem gange i træk."}</p><strong>${formatMatrixDrillTime(elapsed)}</strong><p>${drill.errors} ${drill.errors === 1 ? "fejl" : "fejl"}</p>${completionTroublePairs.length ? `<button class="btn full" type="button" data-action="${troubleAction}">${troubleButtonLabel} (${completionTroublePairs.length})</button>` : ""}<button class="btn secondary full" type="button" data-action="${restartAction}">Start hele tabellen igen</button></section>`
      : `<form class="table-drill-answer" id="answer-form"><fieldset class="table-drill-mode"><legend>Svarmetode</legend><button class="${drill.confirmationMode === "enter" ? "active" : ""}" type="button" data-drill-mode="enter" aria-pressed="${drill.confirmationMode === "enter"}">Bekræft med Enter</button><button class="${drill.confirmationMode === "auto" ? "active" : ""}" type="button" data-drill-mode="auto" aria-pressed="${drill.confirmationMode === "auto"}">Autobekræft</button></fieldset><label for="answer">${isDivision ? "Skriv det manglende tal" : "Skriv resultatet"}</label><input class="sr-only" id="answer" name="answer" inputmode="none" autocomplete="off" readonly><div class="table-drill-answer-preview" aria-live="polite"><span>${isDivision ? `${task.dividend} ÷ ${task.knownFactor}` : `${task.row} × ${task.column}`} =</span><strong id="matrix-drill-answer-preview">?</strong></div><div class="keypad table-drill-keypad ${drill.confirmationMode === "auto" ? "auto" : ""}" aria-label="Taltastatur">${TABLE_DRILL_VALUES.map(number => `<button class="key" type="button" data-key="${number}">${number}</button>`).join("")}<button class="key" type="button" data-key="0">0</button><button class="key utility" type="button" data-key="delete">Slet</button>${drill.confirmationMode === "enter" ? `<button class="key enter" type="button" data-key="enter">Enter</button>` : ""}</div><p id="answer-error" class="error" role="alert"></p></form>`;
    const progressLabel=drill.troubleRound ? "Drillere" : "Udfyldt";
    const timerStatus = state.showExerciseTimer
      ? `<span>Tid: <strong id="matrix-drill-time">${formatMatrixDrillTime(elapsed)}</strong></span>`
      : `<span class="table-drill-time-hidden">Tid skjult</span>`;
    try { await window.JacobModules?.load("obbe-coach"); } catch (error) { console.error(error); }
    app.innerHTML = `${header()}<div class="page table-drill-page"><div class="exercise-head"><button class="btn secondary" data-action="home">← Vælg emne</button>${exerciseLeaderboardLink(drill.topic)}<span class="topic-tag">${drill.previousTroubleRound ? `${drillName} · tidligere drillere` : drill.troubleRound ? `${drillName} · drillere` : drillName}</span></div>${window.ObbeCoach?.render() || ""}<section class="table-drill-card"><div class="table-drill-status">${timerStatus}<button class="table-drill-timer-toggle" type="button" data-action="toggle-exercise-timer" aria-pressed="${state.showExerciseTimer}">${state.showExerciseTimer ? "Skjul tid" : "Vis tid"}</button>${previousTroubleButton}<span>Fejl: <strong>${drill.errors}</strong></span><span>${progressLabel}: <strong>${completedInRound}/${drill.pairs.length}</strong></span></div><div class="table-drill-layout"><div class="table-drill-board">${grid}</div>${answerPanel}</div></section></div>`;
    window.ObbeCoach?.onDrill(drill);
  }
  function renderCountingHand(activeFingers, mirrored = false) {
    // Fingrene vises i rækkefølgen tommel, pege-, lange-, ring- og lillefinger.
    const fingers = ["thumb", "index", "middle", "ring", "little"];
    return `<span class="count-hand ${mirrored ? "mirrored" : ""}" aria-hidden="true">
      <i class="hand-wrist"></i><i class="hand-palm"></i>
      ${fingers.slice(0, activeFingers).map(finger => `<i class="hand-finger ${finger}"></i>`).join("")}
    </span>`;
  }
  function renderCountingHands(count) {
    const firstHand = Math.min(count, 5);
    const secondHand = Math.max(0, count - 5);
    const hands = count === 0
      ? `<span class="count-fist" aria-hidden="true"><i></i></span>`
      : `${renderCountingHand(firstHand)}${secondHand ? renderCountingHand(secondHand, true) : ""}`;
    const label = count === 0 ? "En lukket hånd viser nul fingre" : `${count} ${count === 1 ? "finger" : "fingre"}`;
    return `<div class="hand-counting-field" role="img" aria-label="${label}">${hands}</div>`;
  }
  function closeNegativeNumberLine() {
    negativeNumberLine?.dispose();
    negativeNumberLine = null;
  }

  async function submitAnswer(value, guideDuration = 0) {
    if (state.answered) return;
    const raw = value.trim().replace(",", ".");
    const isUndefinedAnswer = raw === "Kan ikke beregnes" || raw === "Cannot be calculated";
    if (raw === "" || (!isUndefinedAnswer && !Number.isFinite(Number(raw)))) { document.getElementById("answer-error").textContent = "Vælg eller skriv et svar først."; return; }
    const task = state.task, user = state.user;
    const measuredTime = Math.max(.1, (Date.now() - state.taskStartedAt - guideDuration) / 1000);
    const responseTime = measuredTime;
    const correct = MathModules[state.task.topic].evaluate(raw, state.task);
    state.answered = true; state.sessionAnswers.push(correct); if (correct) state.sessionCorrect++;
    const result = { topic:state.task.topic, problem:state.task.expression, answer:isUndefinedAnswer ? "Kan ikke beregnes" : Number(raw), correctAnswer:state.task.answer === "undefined" ? "Kan ikke beregnes" : state.task.answer, correct, responseTime:+responseTime.toFixed(2), timestamp:new Date().toISOString() };
    if (MATRIX_DRILL_TOPICS.has(state.task.topic) && state.matrixDrill) {
      const drill=state.matrixDrill;
      Object.assign(result,{drillSessionId:drill.sessionId,drillStartedAt:new Date(drill.startedAt).toISOString(),drillExpectedCells:drill.pairs.length,drillTroubleRound:drill.troubleRound,drillType:drill.topic});
      if (drill.topic === "tableDrill") Object.assign(result,{drillRow:state.task.row,drillColumn:state.task.column});
      else {
        Object.assign(result,{drillGridRow:state.task.gridRow,drillGridColumn:state.task.gridColumn,divisionDividend:state.task.dividend,divisionKnownDivisor:state.task.knownFactor,divisionQuotient:state.task.quotient,divisionUnknownAxis:state.task.unknownAxis});
        if (drill.currentIndex === 0) result.divisionDrillLayout=divisionDrillLayoutData(drill.layout);
      }
    }
    state.user.results.push(result);
    try {
      if (usingCentralDatabase && !isGuest()) result.remoteId = await appendCurrentPracticeResult( result);
      else await save();
    } catch (error) {
      user.results = user.results.filter(item => item !== result);
      if (state.task !== task || state.view !== "exercise") return false;
      state.sessionAnswers.pop(); if (correct) state.sessionCorrect--; state.answered=false;
      document.getElementById("answer-error").textContent="Svaret kunne ikke gemmes. Kontrollér forbindelsen og prøv igen.";
      console.error(error);
      return;
    }
    if (state.task !== task || state.view !== "exercise") return false;
    if (negativeNumberLine) return true;
    if (MATRIX_DRILL_TOPICS.has(state.task.topic)) {
      const drill=state.matrixDrill;
      const key=matrixDrillPairKey(drill.topic,state.task);
      const attempt={answer:Number(raw), correct, responseTime:result.responseTime};
      drill.cells[key]=attempt;
      drill.roundResults[key]=attempt;
      if (!correct) drill.errors++;
      drill.currentIndex++;
      state.questionNumber++;
      newTask();
      return;
    }
    // Korrekte svar fortsætter straks. Ved fejl skal eleven først trykke på det korrekte svar.
    if (correct) {
      state.questionNumber++;
      newTask();
    } else {
      renderExercise();
    }
  }
  function handleKeypad(key) {
    const input = document.getElementById("answer");
    const form = document.getElementById("answer-form");
    if (!input || !form || state.answered) return;

    if (key === "enter") {
      if (MATRIX_DRILL_TOPICS.has(state.task.topic) && state.matrixDrill?.confirmationMode === "auto") return;
      return submitAnswer(input.value);
    }
    const fixedPrefix=input.dataset.fixedPrefix || "";
    const undefLabel = window.JacobI18n?.t("exercise_undefined_answer") || "Kan ikke beregnes";
    const isUndef = input.value === "Kan ikke beregnes" || input.value === "Cannot be calculated";
    if (key === "undefined") input.value = undefLabel;
    else if (key === "delete") {
      if (fixedPrefix) input.value = fixedPrefix;
      else input.value = isUndef ? "" : input.value.slice(0, -1);
    }
    else if (key === "minus") input.value = isUndef ? "-" : input.value.startsWith("-") ? input.value.slice(1) : `-${input.value}`;
    else if (key === "10" && state.task.topic === "numbers") input.value = "10";
    else if (/^\d$/.test(key) && fixedPrefix) input.value = fixedPrefix + key;
    else if (/^\d$/.test(key) && input.value.replace("-", "").length < 8) input.value = isUndef ? key : input.value + key;

    document.getElementById("answer-error").textContent = "";
    const cellAnswer=document.getElementById("matrix-drill-cell-answer"), axisAnswer=document.getElementById("matrix-drill-axis-answer"), drillPreview=document.getElementById("matrix-drill-answer-preview"), subtractionOnesPreview=document.getElementById("subtraction-ones-preview");
    if (cellAnswer) cellAnswer.textContent=input.value;
    if (axisAnswer) axisAnswer.textContent=input.value || "?";
    if (drillPreview) drillPreview.textContent=input.value || "?";
    if (subtractionOnesPreview) subtractionOnesPreview.textContent=fixedPrefix ? input.value.slice(fixedPrefix.length) || "?" : input.value || "?";
    if (state.task.topic === "subtractionDrill" && state.subtractionConfirmationMode === "auto" && /^\d+$/.test(input.value) && (!fixedPrefix || input.value.length > fixedPrefix.length)) {
      return submitAnswer(input.value);
    }
    if (MATRIX_DRILL_TOPICS.has(state.task.topic) && state.matrixDrill?.confirmationMode === "auto" && /^\d+$/.test(input.value)) {
      const expected=String(state.task.answer);
      if (input.value === expected || !expected.startsWith(input.value)) submitAnswer(input.value);
    }
  }
  function summaryFor(user) {
    const ranked = Object.keys(TOPICS).map(topic => ({ topic, ...getStats(user,topic) })).filter(s=>s.count).sort((a,b)=>(a.accuracy-a.avgTime/100)-(b.accuracy-b.avgTime/100));
    if (!ranked.length) return `${user.name} har endnu ikke løst nogen opgaver.`;
    const weak = ranked[0], strong = ranked[ranked.length-1];
    if (weak.accuracy < .60 || weak.avgTime > 10) return `${user.name} har særligt brug for træning i ${TOPICS[weak.topic].name.toLowerCase()} (${Math.round(weak.accuracy*100)} % rigtige, ${weak.avgTime.toFixed(1)} sek.).`;
    return `${user.name} arbejder stabilt. Stærkest i ${TOPICS[strong.topic].name.toLowerCase()} med ${Math.round(strong.accuracy*100)} % rigtige.`;
  }
  function getOverallStats(user, limit = null) {
    const sorted = practiceResults(user).sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp));
    const items = limit ? sorted.slice(-limit) : sorted;
    if (!items.length) return { count:0, accuracy:0, avgTime:0 };
    return {
      count: items.length,
      accuracy: items.filter(item => item.correct).length / items.length,
      avgTime: items.reduce((sum,item) => sum + recordedTime(item), 0) / items.length,
    };
  }
  function getTrend(user, groups = 6) {
    const items = practiceResults(user).sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp));
    if (!items.length) return [];
    const size = Math.max(1, Math.ceil(items.length / groups));
    const buckets = [];
    for (let i = 0; i < items.length; i += size) {
      const part = items.slice(i, i + size);
      buckets.push({
        accuracy: Math.round(part.filter(item => item.correct).length / part.length * 100),
        time: part.reduce((sum,item) => sum + recordedTime(item), 0) / part.length,
        count: part.length,
      });
    }
    return buckets.slice(-groups);
  }
  function getProgress(user) {
    const items = practiceResults(user).sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp)).slice(-24);
    if (items.length < 4) return { delta:0, direction:"neutral" };
    const middle = Math.floor(items.length / 2), first = items.slice(0,middle), last = items.slice(middle);
    const accuracy = list => list.filter(item => item.correct).length / list.length * 100;
    const delta = Math.round(accuracy(last) - accuracy(first));
    return { delta, direction:delta > 4 ? "up" : delta < -4 ? "down" : "neutral" };
  }
  function accuracyChart(points) {
    if (!points.length) return `<p class="empty">Ingen data endnu.</p>`;
    const coords = points.map((point,index) => {
      const x = points.length === 1 ? 250 : 24 + index * (452 / (points.length - 1));
      const y = 112 - point.accuracy * .88;
      return { x, y, ...point };
    });
    const line = coords.map(point => `${point.x},${point.y}`).join(" ");
    return `<svg class="trend-chart" viewBox="0 0 500 140" role="img" aria-label="Udvikling i procent korrekte svar">
      <line x1="24" y1="24" x2="476" y2="24" class="chart-grid"/><line x1="24" y1="68" x2="476" y2="68" class="chart-grid"/><line x1="24" y1="112" x2="476" y2="112" class="chart-grid"/>
      <text x="2" y="28">100</text><text x="8" y="72">50</text><text x="14" y="116">0</text>
      <polyline points="${line}" class="trend-line"/>
      ${coords.map(point => `<circle cx="${point.x}" cy="${point.y}" r="5" class="trend-dot"><title>${point.accuracy} % rigtige</title></circle>`).join("")}
      ${coords.map((point,index) => `<text x="${point.x}" y="136" text-anchor="middle">${index+1}</text>`).join("")}
    </svg>`;
  }
  function timeChart(points) {
    if (!points.length) return `<p class="empty">Ingen data endnu.</p>`;
    const max = Math.max(12, ...points.map(point => point.time));
    return `<div class="time-chart" role="img" aria-label="Udvikling i gennemsnitlig svartid">${points.map((point,index) => `<div class="time-column"><span>${point.time.toFixed(1)}s</span><i style="height:${Math.max(12, point.time/max*100)}%"></i><small>${index+1}</small></div>`).join("")}</div>`;
  }
  function recommendationFor(topic) {
    return {
      numbers:"Øv små mængder først. Lad eleven pege på hver figur én gang, mens der tælles højt.",
      addition:"Træn korte serier med de valgte tal. Brug konkrete materialer, hvis et bestemt pluspar bliver ved med at drille.",
      marleyAddition:"Lad eleven flytte ét kødben eller én hapser ad gangen og tælle alle godbidderne i skålen, før summen tastes.",
      plusPenalhus:"Lad eleven klikke hvert tal færdigt på Øbbe og Luigi, og tælle alle tingene på bordet (én ad gangen) før summen tastes.",
      tenFriends:"Lad eleven tælle pizzaens tomme pladser og finde makkeren, så de to tal tilsammen giver 10.",
      additionColumn:"Arbejd fra højre mod venstre. Lad eleven sige hver kolonne højt, før cifrene trækkes på plads.",
      basics:"Øv reglerne med 0 og 1 i korte serier. Tal især om, hvorfor division med 0 ikke kan beregnes.",
      multiplication:"Træn korte serier i de tabeller, hvor svartiden er højest. Stop, mens sikkerheden stadig er god.",
      tableDrill:"Brug drillen til at finde de gangestykker, der tager længst tid. Øv derefter netop disse i korte serier.",
      divisionDrill:"Brug drillen til at finde de divisionsstykker, der tager længst tid. Knyt hvert stykke tilbage til det tilsvarende gangestykke.",
      subtractionBorrowing:"Lad eleven sige hvert trin højt: Kan ikke, lån en tier, regn enerne og regn tierne.",
      pemdas:"Lad eleven markere gange- og divisionsled før udregningen. Brug få led og øg gradvist.",
      negatives:"Brug tallinje og lad eleven forklare retningen, før svaret tastes. Start med plus og minus.",
      distributive:"Lad eleven sige de to delprodukter højt, før de lægges sammen. Brug små tal først.",
      letters:"Øv få bogstaver ad gangen. Sig bogstavets lyd højt, og lad barnet navngive billedet efter valget.",
    }[topic];
  }

  /* Bevarer rækkefølgen i gangestykket: 7×9 og 9×7 samles hver for sig. */
  function multiplicationPairStats(user) {
    const grouped = new Map();
    (user.results || []).filter(item => item.topic === "multiplication").forEach(item => {
      const match = String(item.problem).match(/^\s*(\d+)\s*[×x*]\s*(\d+)\s*$/);
      if (!match) return;
      const a = Number(match[1]), b = Number(match[2]);
      if (a < 0 || a > 10 || b < 0 || b > 10) return;
      const key = `${a}-${b}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(item);
    });
    return grouped;
  }

  /* Pluspar bevarer også rækkefølgen: 7+2 og 2+7 vurderes hver for sig. */
  function additionPairStats(user) {
    const grouped = new Map();
    (user.results || []).filter(item => item.topic === "addition").forEach(item => {
      const match = String(item.problem).match(/^\s*(\d+)\s*\+\s*(\d+)\s*$/);
      if (!match) return;
      const a = Number(match[1]), b = Number(match[2]);
      if (!SINGLE_DIGITS.includes(a) || !SINGLE_DIGITS.includes(b)) return;
      const key = `${a}-${b}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(item);
    });
    return grouped;
  }

  function additionColumnStats(user) {
    const grouped = new Map();
    practiceResults(user || { results:[] }).filter(item => item.topic === "additionColumn").forEach(item => {
      const match = String(item.problem).match(/^\s*(\d{2})\s*\+\s*(\d{2})\s*$/);
      if (!match) return;
      const key = `${Number(match[1])}+${Number(match[2])}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(item);
    });
    return grouped;
  }

  function additionColumnCorrectCount(items = []) {
    return items.filter(item => item.correct === true).length;
  }

  function additionColumnLevelIndex(user) {
    const stats = additionColumnStats(user || { results:[] });
    const unfinishedLevel = COLUMN_ADDITION_LEVELS.findIndex(level => level.tasks.some(task => additionColumnCorrectCount(stats.get(task.key)) < 2));
    return unfinishedLevel < 0 ? COLUMN_ADDITION_LEVELS.length - 1 : unfinishedLevel;
  }

  function additionColumnLevelProgress(user, levelIndex) {
    const stats = additionColumnStats(user || { results:[] });
    const level = COLUMN_ADDITION_LEVELS[levelIndex] || COLUMN_ADDITION_LEVELS[0];
    const completed = level.tasks.filter(task => additionColumnCorrectCount(stats.get(task.key)) >= 2).length;
    return { completed, total:level.tasks.length, level:level.name };
  }

  /* Étcifrede minusstykker grupperes efter det eksakte par (fx "5-3").
     Tocifrede minusstykker grupperes efter ét-mønster (fx "ones:2-4"),
     fordi 52−4, 82−4 og 32−4 alle tester samme étter-færdighed. */
  function subtractionDrillPairStats(user) {
    const grouped=new Map();
    (user.results || []).filter(item => item.topic === "subtractionDrill").forEach(item => {
      const match=String(item.problem).match(/^\s*(\d{1,2})\s*[−-]\s*(\d)\s*$/);
      if (!match) return;
      const minuend=Number(match[1]), subtrahend=Number(match[2]);
      const isSingle=SINGLE_DIGITS.includes(minuend) && subtrahend <= minuend;
      const isTwoDigit=minuend >= 10 && minuend <= 99 && SINGLE_DIGITS.includes(subtrahend);
      if (!isSingle && !isTwoDigit) return;
      const key=isTwoDigit ? `ones:${minuend % 10}-${subtrahend}` : `${minuend}-${subtrahend}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(item);
    });
    return grouped;
  }

  function subtractionDrillExactPairStats(user) {
    const grouped=new Map();
    (user.results || []).filter(item => item.topic === "subtractionDrill").forEach(item => {
      const match=String(item.problem).match(/^\s*(\d{1,2})\s*[−-]\s*(\d)\s*$/);
      if (!match) return;
      const key=`${Number(match[1])}-${Number(match[2])}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(item);
    });
    return grouped;
  }

  function subtractionDrillLevelProgress(user, index) {
    const level=SUBTRACTION_DRILL_LEVELS[index];
    if (!level?.facts) return { learned:0, total:0, complete:true };
    const grouped=subtractionDrillPairStats(user);
    const learned=level.facts.filter(fact => drillMastery(grouped.get(index === 0 ? `${fact.minuend}-${fact.subtrahend}` : `ones:${fact.minuend % 10}-${fact.subtrahend}`) || []).learned).length;
    return { learned, total:level.facts.length, complete:learned === level.facts.length };
  }

  function subtractionDrillLevelIndex(user) {
    for (let index=0; index<SUBTRACTION_DRILL_LEVELS.length - 1; index++) {
      if (!subtractionDrillLevelProgress(user, index).complete) return index;
    }
    return SUBTRACTION_DRILL_LEVELS.length - 1;
  }

  function subtractionDrillTroubleFacts(user) {
    const grouped=subtractionDrillPairStats(user);
    return [...grouped.entries()].flatMap(([key,items]) => {
      const ordered=[...items].sort((a,b)=>new Date(a.timestamp)-new Date(b.timestamp));
      const mastery=drillMastery(ordered);
      const mistakes=ordered.filter(item=>!item.correct);
      if (!mistakes.length || mastery.learned) return [];
      const latest=ordered.at(-1);
      const severity=mistakes.length * 10 + mistakes.filter(item=>recordedTime(item)>5).length * 2 + (latest && !latest.correct ? 5 : 0) - mastery.streak;
      if (key.startsWith("ones:")) {
        const [ones,subtrahend]=key.slice("ones:".length).split("-").map(Number);
        return SINGLE_DIGITS.includes(ones) && SINGLE_DIGITS.includes(subtrahend) ? [{key,type:"ones",ones,subtrahend,severity}] : [];
      }
      const [minuend,subtrahend]=key.split("-").map(Number);
      return SINGLE_DIGITS.includes(minuend) && SINGLE_DIGITS.includes(subtrahend) && subtrahend<=minuend
        ? [{key,type:"single",minuend,subtrahend,severity}]
        : [];
    }).sort((a,b)=>b.severity-a.severity || a.key.localeCompare(b.key));
  }

  function syncSubtractionDrillTroubles(user) {
    if (!Array.isArray(state.subtractionDrillTroubles)) return [];
    const facts=subtractionDrillTroubleFacts(user);
    const byKey=new Map(facts.map(fact=>[fact.key,fact]));
    const active=[];
    for (const key of state.subtractionDrillTroubles) {
      const fact=byKey.get(key);
      if (fact && !active.some(item=>item.key===key)) active.push(fact);
    }
    for (const fact of facts) {
      if (active.length>=3) break;
      if (!active.some(item=>item.key===fact.key)) active.push(fact);
    }
    state.subtractionDrillTroubles=active.map(fact=>fact.key);
    return active;
  }

  function numberValueStats(user) {
    const grouped = new Map();
    (user.results || []).filter(item => item.topic === "numbers").forEach(item => {
      const match = String(item.problem).match(/^Antal\s+(\d+)$/);
      if (!match) return;
      const number = Number(match[1]);
      if (number < 0 || number > 10) return;
      if (!grouped.has(String(number))) grouped.set(String(number), []);
      grouped.get(String(number)).push(item);
    });
    return grouped;
  }

  // En opgave er lært, når eleven på et tidspunkt har haft tre hurtige,
  // korrekte besvarelser i træk. Tidsgrænsen gives af det enkelte emne.
  function drillMastery(items, maxSeconds = 5) {
    const ordered = [...items].sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp));
    let streak = 0, learned = false;
    ordered.forEach(item => {
      streak = item.correct && recordedTime(item) <= maxSeconds ? streak + 1 : 0;
      if (streak >= 3) learned = true;
    });
    if (learned) return { learned:true, streak:3 };
    let currentStreak = 0;
    for (let i = ordered.length - 1; i >= 0; i--) {
      if (ordered[i].correct && recordedTime(ordered[i]) <= maxSeconds) currentStreak++;
      else break;
    }
    return { learned:false, streak:Math.min(2,currentStreak) };
  }

  // Tallene har to varige trin. Tre hurtige svar i træk giver sølv;
  // yderligere tre hurtige svar i træk giver guld. En langsom eller forkert
  // besvarelse nulstiller kun fremdriften mod det næste trin.
  function numberMastery(items, maxSeconds = 10) {
    const ordered = [...items].sort((a,b) => new Date(a.timestamp) - new Date(b.timestamp));
    let stage = "none", streak = 0;
    ordered.forEach(item => {
      streak = item.correct && recordedTime(item) <= maxSeconds ? streak + 1 : 0;
      if (stage === "none" && streak >= 3) {
        stage = "silver";
        streak = 0;
      } else if (stage === "silver" && streak >= 3) {
        stage = "gold";
        streak = 0;
      }
    });
    return { stage, streak:stage === "gold" ? 3 : Math.min(2, streak) };
  }

  function numberPracticeWeight(mastery) {
    if (mastery.stage === "gold") return .1;
    if (mastery.stage === "silver") return .5;
    return 1;
  }

  const accuracyColor = (accuracy) => `hsl(${Math.round(accuracy * 1.2)} 72% 86%)`;
  const responseTimeColor = (seconds) => {
    const capped = Math.min(10, Math.max(0, seconds));
    return `hsl(${Math.round((1 - capped / 10) * 120)} 72% 86%)`;
  };

  function renderMultiplicationDetail(user) {
    const grouped = multiplicationPairStats(user);
    const columns = Array.from({length:11}, (_,i) => i);
    const learnedCount = [...grouped.values()].filter(items => drillMastery(items).learned).length;
    const cells = (a) => columns.map(b => {
      const items = grouped.get(`${a}-${b}`) || [];
      if (!items.length) return `<td class="pair-cell empty-pair" title="${a} × ${b}: ingen svar"><strong>—</strong><small>0 svar</small></td>`;
      const correctCount = items.filter(item => item.correct).length;
      const accuracy = Math.round(correctCount / items.length * 100);
      const avgTime = items.reduce((sum,item) => sum + recordedTime(item), 0) / items.length;
      const mastery = drillMastery(items);
      return `<td class="pair-cell ${mastery.learned?"learned-pair":""}" style="background:${responseTimeColor(avgTime)}" title="${a} × ${b}: ${accuracy} % rigtige, ${avgTime.toFixed(1)} sekunder i snit"><div class="pair-cell-main"><span class="pair-pie" style="--correct:${accuracy}%" role="img" aria-label="${accuracy} % korrekte og ${100-accuracy} % forkerte"></span><strong>${accuracy} %</strong></div><small>${items.length} svar · ${avgTime.toFixed(1)} s</small><span class="pair-mastery ${mastery.learned?"learned":""}">${mastery.learned?"✓ Lært":`${mastery.streak}/3 hurtige i træk`}</span></td>`;
    }).join("");

    return `<section class="pair-detail" aria-labelledby="pair-detail-title">
      <div class="pair-detail-head"><div><span class="eyebrow">Detaljer</span><h3 id="pair-detail-title">Lille tabel – hvert talpar</h3><p>Et talpar er lært efter 3 grønne flueben i træk: korrekt på højst 5 sekunder. 7 × 9 og 9 × 7 vurderes hver for sig.</p></div><div class="pair-detail-actions"><span class="mastery-summary"><strong>${learnedCount}</strong> af 121 lært</span><button class="btn secondary" data-action="close-topic-detail">Luk</button></div></div>
      <div class="time-scale"><span>0 s</span><i></i><span>10 s</span><small>Grøn = hurtigt, rød = 10 sekunder</small></div>
      <div class="pair-table-scroll" tabindex="0" aria-label="Statistik for gangestykker fra 0 til 10">
        <table class="pair-table"><thead><tr><th scope="col">×</th>${columns.map(b => `<th scope="col">${b}</th>`).join("")}</tr></thead><tbody>
          ${columns.map(a => `<tr><th scope="row">${a}</th>${cells(a)}</tr>`).join("")}
        </tbody></table>
      </div>
    </section>`;
  }

  function renderAdditionDetail(user) {
    const grouped = additionPairStats(user);
    const columns = [...SINGLE_DIGITS];
    const learnedCount = [...grouped.values()].filter(items => drillMastery(items).learned).length;
    const cells = (a) => columns.map(b => {
      const items = grouped.get(`${a}-${b}`) || [];
      if (!items.length) return `<td class="pair-cell empty-pair" title="${a} + ${b}: ingen svar"><strong>—</strong><small>0 svar</small></td>`;
      const accuracy = Math.round(items.filter(item => item.correct).length / items.length * 100);
      const avgTime = items.reduce((sum,item) => sum + recordedTime(item), 0) / items.length;
      const mastery = drillMastery(items);
      return `<td class="pair-cell ${mastery.learned?"learned-pair":""}" style="background:${responseTimeColor(avgTime)}" title="${a} + ${b}: ${accuracy} % rigtige, ${avgTime.toFixed(1)} sekunder i snit"><div class="pair-cell-main"><span class="pair-pie" style="--correct:${accuracy}%" role="img" aria-label="${accuracy} % korrekte og ${100-accuracy} % forkerte"></span><strong>${accuracy} %</strong></div><small>${items.length} svar · ${avgTime.toFixed(1)} s</small><span class="pair-mastery ${mastery.learned?"learned":""}">${mastery.learned?"✓ Lært":`${mastery.streak}/3 hurtige i træk`}</span></td>`;
    }).join("");

    return `<section class="pair-detail" aria-labelledby="addition-detail-title">
      <div class="pair-detail-head"><div><span class="eyebrow">Detaljer</span><h3 id="addition-detail-title">Plusstykker – hvert talpar</h3><p>Et pluspar er lært efter 3 grønne flueben i træk: korrekt på højst 5 sekunder. 7 + 2 og 2 + 7 vurderes hver for sig.</p></div><div class="pair-detail-actions"><span class="mastery-summary"><strong>${learnedCount}</strong> af 100 lært</span><button class="btn secondary" data-action="close-topic-detail">Luk</button></div></div>
      <div class="time-scale"><span>0 s</span><i></i><span>10 s</span><small>Grøn = hurtigt, rød = 10 sekunder</small></div>
      <div class="pair-table-scroll" tabindex="0" aria-label="Statistik for plusstykker med tal fra 0 til 9">
        <table class="pair-table addition-table"><thead><tr><th scope="col">+</th>${columns.map(b => `<th scope="col">${b}</th>`).join("")}</tr></thead><tbody>
          ${columns.map(a => `<tr><th scope="row">${a}</th>${cells(a)}</tr>`).join("")}
        </tbody></table>
      </div>
    </section>`;
  }

  function renderNumbersDetail(user) {
    const grouped = numberValueStats(user);
    const values = Array.from({length:11},(_,index)=>index);
    const stages = [...grouped.values()].map(items => numberMastery(items));
    const silverCount = stages.filter(item => item.stage === "silver").length;
    const goldCount = stages.filter(item => item.stage === "gold").length;
    const cards = values.map(number => {
      const items = grouped.get(String(number)) || [];
      if (!items.length) return `<article class="number-stat-card empty-pair"><strong>${number}</strong><span>—</span><small>0 svar</small><em>0/3 mod sølv</em></article>`;
      const accuracy = Math.round(items.filter(item => item.correct).length / items.length * 100);
      const avgTime = items.reduce((sum,item) => sum + recordedTime(item), 0) / items.length;
      const mastery = numberMastery(items);
      const progress = mastery.stage === "gold" ? "Guld" : mastery.stage === "silver" ? `Sølv · ${mastery.streak}/3 mod guld` : `${mastery.streak}/3 mod sølv`;
      return `<article class="number-stat-card ${mastery.stage === "gold" ? "learned-pair" : mastery.stage === "silver" ? "silver-number" : ""}" style="background:${responseTimeColor(avgTime)}"><strong>${number}</strong><div class="pair-cell-main"><span class="pair-pie" style="--correct:${accuracy}%" role="img" aria-label="${accuracy} % korrekte og ${100-accuracy} % forkerte"></span><span>${accuracy} %</span></div><small>${items.length} svar · ${avgTime.toFixed(1)} s</small><em class="${mastery.stage !== "none" ? "learned" : ""}">${progress}</em></article>`;
    }).join("");
    return `<section class="pair-detail" aria-labelledby="numbers-detail-title">
      <div class="pair-detail-head"><div><span class="eyebrow">Detaljer</span><h3 id="numbers-detail-title">Tallene – hvert antal</h3><p>3 korrekte i træk på højst 10 sekunder giver sølv. De næste 3 giver guld.</p></div><div class="pair-detail-actions"><span class="mastery-summary"><strong>${silverCount}</strong> sølv · <strong>${goldCount}</strong> guld</span><button class="btn secondary" data-action="close-topic-detail">Luk</button></div></div>
      <div class="time-scale"><span>0 s</span><i></i><span>10 s</span><small>Grøn = hurtigt, rød = 10 sekunder</small></div>
      <div class="number-stat-grid">${cards}</div>
    </section>`;
  }

  function negativePatternStats(user) {
    const grouped = new Map();
    (user.results || []).filter(item => item.topic === "negatives").forEach(item => {
      const match = String(item.problem).match(/^\s*\(?([+-]?\d+)\)?\s*([+−×x*])\s*\(?([+-]?\d+)\)?\s*$/);
      if (!match) return;
      const a = Number(match[1]), b = Number(match[3]);
      if (a === 0 || b === 0) return;
      const op = match[2] === "x" || match[2] === "*" ? "×" : match[2];
      const key = `${op}-${a > 0 ? "+" : "−"}${b > 0 ? "+" : "−"}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(item);
    });
    return grouped;
  }

  function renderNegativeDetail(user) {
    const grouped = negativePatternStats(user);
    const operations = [{symbol:"+",name:"Addition"},{symbol:"−",name:"Subtraktion"},{symbol:"×",name:"Multiplikation"}];
    const signs = [["+","+"],["+","−"],["−","+"],["−","−"]];
    const card = (op, left, right) => {
      const items = grouped.get(`${op}-${left}${right}`) || [];
      const label = `${left} ${op} ${right}`;
      if (!items.length) return `<article class="sign-card empty-pair"><strong>${label}</strong><span>—</span><small>0 svar</small></article>`;
      const accuracy = Math.round(items.filter(item => item.correct).length / items.length * 100);
      const avgTime = items.reduce((sum,item) => sum + item.responseTime, 0) / items.length;
      return `<article class="sign-card" style="background:${accuracyColor(accuracy)}"><strong>${label}</strong><span>${accuracy} %</span><small>${items.length} svar · ${avgTime.toFixed(1)} s</small></article>`;
    };
    return `<section class="pair-detail" aria-labelledby="negative-detail-title">
      <div class="pair-detail-head"><div><span class="eyebrow">Detaljer</span><h3 id="negative-detail-title">Negative tal – fortegnskombinationer</h3><p>Se præcis hvilke kombinationer af positive og negative tal eleven mestrer.</p></div><button class="btn secondary" data-action="close-topic-detail">Luk</button></div>
      <div class="accuracy-scale"><span>0 %</span><i></i><span>100 %</span><small>Rød = 0 %, grøn = 100 %</small></div>
      <div class="sign-sections">${operations.map(operation => `<section><h4>${operation.name} (${operation.symbol})</h4><div class="sign-grid">${signs.map(sign => card(operation.symbol, sign[0], sign[1])).join("")}</div></section>`).join("")}</div>
    </section>`;
  }

  function tableDrillSessions(user) {
    const sessions=new Map();
    (user.results || []).filter(item => item.drillSessionId && ["tableDrill","tableDrillSession"].includes(item.topic)).forEach(item => {
      const id=String(item.drillSessionId);
      if (!sessions.has(id)) sessions.set(id,{id,startedAt:item.drillStartedAt || item.timestamp,lastActivity:item.timestamp,endedAt:null,status:null,expected:Number(item.drillExpectedCells)||81,troubleRound:Boolean(item.drillTroubleRound),attempts:{}});
      const session=sessions.get(id);
      if (new Date(item.drillStartedAt || item.timestamp) < new Date(session.startedAt)) session.startedAt=item.drillStartedAt || item.timestamp;
      if (new Date(item.timestamp) > new Date(session.lastActivity)) session.lastActivity=item.timestamp;
      session.expected=Math.max(session.expected,Number(item.drillExpectedCells)||0);
      session.troubleRound=session.troubleRound || Boolean(item.drillTroubleRound);
      if (item.recordType === "tableDrillSession") { session.endedAt=item.drillEndedAt || item.timestamp; session.status=item.drillStatus || "abandoned"; return; }
      const match=String(item.problem || "").match(/^(\d+)\s*×\s*(\d+)$/);
      const row=Number(item.drillRow || match?.[1]), column=Number(item.drillColumn || match?.[2]);
      if (TABLE_DRILL_VALUES.includes(row) && TABLE_DRILL_VALUES.includes(column)) session.attempts[`${row}-${column}`]=item;
    });
    return [...sessions.values()].sort((left,right) => new Date(right.startedAt) - new Date(left.startedAt));
  }

  function renderTableDrillHistory(user) {
    const sessions=tableDrillSessions(user);
    const dateLabel=value => new Intl.DateTimeFormat("da-DK",{weekday:"short",day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date(value));
    const timeLabel=value => new Intl.DateTimeFormat("da-DK",{hour:"2-digit",minute:"2-digit"}).format(new Date(value));
    const heatmap=session => `<table class="table-drill-history-grid" aria-label="Heatmap for Gange-drill startet ${dateLabel(session.startedAt)} klokken ${timeLabel(session.startedAt)}"><thead><tr><th aria-hidden="true"></th>${TABLE_DRILL_VALUES.map(column => `<th scope="col">${column}</th>`).join("")}</tr></thead><tbody>${TABLE_DRILL_VALUES.map(row => `<tr><th scope="row">${row}</th>${TABLE_DRILL_VALUES.map(column => { const attempt=session.attempts[`${row}-${column}`]; const label=attempt ? `${row} gange ${column}: ${attempt.correct ? "korrekt" : "forkert"} på ${recordedTime(attempt).toFixed(1)} sekunder` : `${row} gange ${column}: ikke besvaret`; return `<td class="${attempt ? "answered" : ""} ${attempt && !attempt.correct ? "wrong" : ""}" ${attempt ? `style="${matrixDrillCellStyle(attempt)}"` : ""} title="${label}" aria-label="${label}">${attempt ? `<strong>${row*column}</strong>${attempt.correct ? "" : "<i>×</i>"}` : ""}</td>`; }).join("")}</tr>`).join("")}</tbody></table>`;
    const cards=sessions.map(session => {
      const answered=Object.keys(session.attempts).length;
      const completed=session.status === "completed" || answered >= session.expected;
      const active=!completed && !session.endedAt && Date.now()-new Date(session.lastActivity).getTime() < 120000;
      const status=completed ? "Afsluttet" : active ? "I gang" : "Forladt";
      const end=session.endedAt || (!active ? session.lastActivity : null);
      return `<article class="table-drill-history-card"><header><div><span class="eyebrow">${dateLabel(session.startedAt)}</span><h4>${session.troubleRound ? "Drillerunde" : "Gange-drill"}</h4><p>Start ${timeLabel(session.startedAt)} · ${end ? `slut ${timeLabel(end)}` : `senest aktiv ${timeLabel(session.lastActivity)}`}</p></div><div class="table-drill-history-status ${completed ? "completed" : active ? "active" : "abandoned"}"><strong>${status}</strong><span>${answered}/${session.expected}</span></div></header>${heatmap(session)}</article>`;
    }).join("");
    return `<section class="pair-detail table-drill-history" aria-labelledby="table-drill-history-title"><div class="pair-detail-head"><div><span class="eyebrow">Sessionshistorik</span><h3 id="table-drill-history-title">Alle heatmaps</h3><p>Alle afsluttede og forladte Gange-drill-sessioner bevares.</p></div><button class="btn secondary" data-action="close-topic-detail">Luk</button></div>${cards ? `<div class="table-drill-history-list">${cards}</div>` : `<p class="empty">Ingen gemte Gange-drill-sessioner endnu. Nye drills vises her, så snart eleven har besvaret den første opgave.</p>`}</section>`;
  }

  function normalizeDivisionDrillLayout(value) {
    if (!Array.isArray(value)) return [];
    return value.slice(0,81).map((entry,index) => {
      const knownFactor=Number(Array.isArray(entry) ? entry[0] : entry?.knownFactor);
      const quotient=Number(Array.isArray(entry) ? entry[1] : entry?.quotient);
      const unknownAxis=(Array.isArray(entry) ? entry[2] : entry?.unknownAxis) === "row" ? "row" : "column";
      if (!TABLE_DRILL_VALUES.includes(knownFactor) || !TABLE_DRILL_VALUES.includes(quotient)) return null;
      return {knownFactor,quotient,dividend:knownFactor*quotient,unknownAxis,gridRow:Math.floor(index/9)+1,gridColumn:index%9+1};
    }).filter(Boolean);
  }

  function divisionDrillSessions(user) {
    const sessions=new Map();
    (user.results || []).filter(item => item.drillSessionId && ["divisionDrill","divisionDrillSession"].includes(item.topic)).forEach(item => {
      const id=String(item.drillSessionId);
      if (!sessions.has(id)) sessions.set(id,{id,startedAt:item.drillStartedAt || item.timestamp,lastActivity:item.timestamp,endedAt:null,status:null,expected:Number(item.drillExpectedCells)||81,troubleRound:Boolean(item.drillTroubleRound),attempts:{},layout:[]});
      const session=sessions.get(id);
      if (new Date(item.drillStartedAt || item.timestamp) < new Date(session.startedAt)) session.startedAt=item.drillStartedAt || item.timestamp;
      if (new Date(item.timestamp) > new Date(session.lastActivity)) session.lastActivity=item.timestamp;
      session.expected=Math.max(session.expected,Number(item.drillExpectedCells)||0);
      session.troubleRound=session.troubleRound || Boolean(item.drillTroubleRound);
      const layout=normalizeDivisionDrillLayout(item.divisionDrillLayout);
      if (layout.length === 81) session.layout=layout;
      if (item.recordType === "divisionDrillSession") { session.endedAt=item.drillEndedAt || item.timestamp; session.status=item.drillStatus || "abandoned"; return; }
      const gridRow=Number(item.drillGridRow), gridColumn=Number(item.drillGridColumn);
      if (TABLE_DRILL_VALUES.includes(gridRow) && TABLE_DRILL_VALUES.includes(gridColumn)) session.attempts[`${gridRow}-${gridColumn}`]=item;
    });
    return [...sessions.values()].sort((left,right) => new Date(right.startedAt) - new Date(left.startedAt));
  }

  function renderDivisionDrillHistory(user) {
    const sessions=divisionDrillSessions(user);
    const dateLabel=value => new Intl.DateTimeFormat("da-DK",{weekday:"short",day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date(value));
    const timeLabel=value => new Intl.DateTimeFormat("da-DK",{hour:"2-digit",minute:"2-digit"}).format(new Date(value));
    const heatmap=session => `<table class="table-drill-history-grid division-drill-history-grid" aria-label="Heatmap for division-drill startet ${dateLabel(session.startedAt)} klokken ${timeLabel(session.startedAt)}"><thead><tr><th aria-hidden="true">÷</th>${TABLE_DRILL_VALUES.map(() => `<th aria-hidden="true"></th>`).join("")}</tr></thead><tbody>${TABLE_DRILL_VALUES.map(row => `<tr><th aria-hidden="true"></th>${TABLE_DRILL_VALUES.map(column => { const pair=session.layout.find(item=>item.gridRow===row&&item.gridColumn===column), attempt=session.attempts[`${row}-${column}`]; const dividend=pair?.dividend ?? Number(attempt?.divisionDividend); const divisor=pair?.knownFactor ?? Number(attempt?.divisionKnownDivisor); const quotient=pair?.quotient ?? Number(attempt?.divisionQuotient); const hasFact=Number.isFinite(dividend)&&Number.isFinite(divisor)&&Number.isFinite(quotient); const label=hasFact ? `${dividend} divideret med ${divisor} er ${quotient}${attempt ? `: ${attempt.correct ? "korrekt" : "forkert"} på ${recordedTime(attempt).toFixed(1)} sekunder` : ": ikke besvaret"}` : "Placering uden registreret opgave"; return `<td class="${attempt ? "answered" : ""} ${attempt && !attempt.correct ? "wrong" : ""}" ${attempt ? `style="${matrixDrillCellStyle(attempt)}"` : ""} title="${label}" aria-label="${label}">${hasFact ? `<strong>${dividend}</strong>${attempt && !attempt.correct ? "<i>×</i>" : ""}` : ""}</td>`; }).join("")}</tr>`).join("")}</tbody></table>`;
    const cards=sessions.map(session => {
      const answered=Object.keys(session.attempts).length;
      const completed=session.status === "completed" || answered >= session.expected;
      const active=!completed && !session.endedAt && Date.now()-new Date(session.lastActivity).getTime() < 120000;
      const status=completed ? "Afsluttet" : active ? "I gang" : "Forladt";
      const end=session.endedAt || (!active ? session.lastActivity : null);
      return `<article class="table-drill-history-card"><header><div><span class="eyebrow">${dateLabel(session.startedAt)}</span><h4>${session.troubleRound ? "Drillerunde" : "Division-drill"}</h4><p>Start ${timeLabel(session.startedAt)} · ${end ? `slut ${timeLabel(end)}` : `senest aktiv ${timeLabel(session.lastActivity)}`}</p></div><div class="table-drill-history-status ${completed ? "completed" : active ? "active" : "abandoned"}"><strong>${status}</strong><span>${answered}/${session.expected}</span></div></header>${heatmap(session)}</article>`;
    }).join("");
    return `<section class="pair-detail table-drill-history" aria-labelledby="division-drill-history-title"><div class="pair-detail-head"><div><span class="eyebrow">Sessionshistorik</span><h3 id="division-drill-history-title">Alle Division-heatmaps</h3><p>Alle sessioner bevares. Farverne viser elevens svartid og fejl for hvert divisionsstykke.</p></div><button class="btn secondary" data-action="close-topic-detail">Luk</button></div>${cards ? `<div class="table-drill-history-list">${cards}</div>` : `<p class="empty">Ingen gemte Division-drill-sessioner endnu. Nye drills vises her, så snart eleven har besvaret den første opgave.</p>`}</section>`;
  }

  function renderRegistrations() {
    if (!state.user?.canManageRegistrations) return "";
    const disabled = registrations.loading ? "disabled" : "";
    const rows = registrations.rows.map(user => `<form class="registration-row" data-registration-form="${escapeHtml(user.id)}">
      <div class="registration-identity"><button type="button" class="registration-profile" data-action="open-registration-profile" data-registration-student="${escapeHtml(user.id)}"><strong>${escapeHtml(user.username)}</strong><span>Vis elevkort →</span></button><small>${escapeHtml(user.name)} · Oprettet ${new Intl.DateTimeFormat("da-DK").format(new Date(user.created_at))}</small></div>
      <span class="registration-status">${user.assigned ? escapeHtml(user.class_name || "Tilknyttet dig") : "Uden klasse"}</span>
      <label class="sr-only" for="registration-class-${escapeHtml(user.id)}">Klasse til ${escapeHtml(user.username)}</label>
      <select id="registration-class-${escapeHtml(user.id)}" name="classId" required ${disabled}>
        <option value="">Vælg klasse</option>
        ${db.classes.map(item => `<option value="${escapeHtml(item.id)}" ${item.id === user.class_id ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}
      </select><button class="btn" type="submit" ${disabled}>${user.assigned ? "Flyt til klasse" : "Placér i klasse"}</button>
    </form>`).join("");
    return `<section id="self-registered-panel" class="class-manager registrations-panel" aria-label="Selvoprettede brugere">
      <div class="class-manager-title"><div><span class="eyebrow">Brugeroversigt</span><h2>Selvoprettede brugere</h2></div><button class="btn secondary" type="button" data-action="toggle-registrations" aria-expanded="${registrations.open}" ${disabled}>${registrations.open ? "Luk oversigt" : "Åbn oversigt"}</button></div>
      ${registrations.open ? `<p>Nye selvoprettede brugere gemmer kun resultater på deres egen enhed. Eksisterende klasseelever beholder deres fælles resultater. Du kan redigere kontoen og placere den i en klasse; det ændrer ikke resultatlagringen.</p>
        <form id="registration-search-form" class="registration-search"><label class="sr-only" for="registration-search">Søg efter brugernavn eller navn</label><input id="registration-search" name="search" type="search" maxlength="40" placeholder="Søg efter brugernavn eller navn" value="${escapeHtml(registrations.search)}" ${disabled}><button class="btn secondary" type="submit" ${disabled}>Søg</button><button class="btn secondary" type="button" data-action="refresh-registrations" ${disabled}>Opdatér</button></form>
        <p role="status">${registrations.loading ? "Henter brugere…" : escapeHtml(registrations.notice)}</p><p class="error" role="alert">${escapeHtml(registrations.error)}</p>
        ${rows || (!registrations.loading && !registrations.error ? '<p class="empty">Ingen selvoprettede brugere fundet.</p>' : "")}
        <div class="registration-pages"><button class="btn secondary" type="button" data-action="previous-registrations" ${registrations.offset === 0 ? "disabled" : disabled}>Forrige</button><span>Side ${Math.floor(registrations.offset / 50) + 1}</span><button class="btn secondary" type="button" data-action="next-registrations" ${!registrations.more ? "disabled" : disabled}>Næste</button></div>` : ""}
    </section>`;
  }

  function sortedSiteSuggestions() {
    const key = siteSuggestions.sortKey;
    const dir = siteSuggestions.sortDir === "asc" ? 1 : -1;
    return [...siteSuggestions.rows].sort((a, b) => {
      const left = key === "created_at" ? new Date(a.created_at).getTime() : String(a[key] || "").toLocaleLowerCase("da");
      const right = key === "created_at" ? new Date(b.created_at).getTime() : String(b[key] || "").toLocaleLowerCase("da");
      if (left < right) return -1 * dir;
      if (left > right) return 1 * dir;
      return 0;
    });
  }

  function renderSiteSuggestions() {
    if (!state.user?.canManageRegistrations) return "";
    const disabled = siteSuggestions.loading ? "disabled" : "";
    const sortAttr = key => siteSuggestions.sortKey === key ? `aria-sort="${siteSuggestions.sortDir === "asc" ? "ascending" : "descending"}"` : 'aria-sort="none"';
    const rows = sortedSiteSuggestions().map(row => {
      const when = new Intl.DateTimeFormat("da-DK", { dateStyle:"short", timeStyle:"short" }).format(new Date(row.created_at));
      return `<tr>
        <td>${escapeHtml(row.display_name || "Gæst")}</td>
        <td><time datetime="${escapeHtml(row.created_at)}">${escapeHtml(when)}</time></td>
        <td class="suggestions-message">${escapeHtml(row.message || "")}</td>
        <td class="suggestions-delete"><button class="btn danger compact" type="button" data-action="delete-site-suggestion" data-suggestion-id="${escapeHtml(row.id)}" ${disabled}>Slet</button></td>
      </tr>`;
    }).join("");
    return `<section id="site-suggestions-panel" class="class-manager suggestions-panel" aria-label="Forslag til siden">
      <div class="class-manager-title"><div><span class="eyebrow">Feedback</span><h2>Forslag til jacobmatematik.dk</h2></div><button class="btn secondary" type="button" data-action="toggle-site-suggestions" aria-expanded="${siteSuggestions.open}" ${disabled}>${siteSuggestions.open ? "Luk oversigt" : "Åbn oversigt"}</button></div>
      ${siteSuggestions.open ? `<p>Beskeder fra gæster og indloggede brugere. Brugernavn er “Gæst”, hvis afsenderen ikke var logget ind.</p>
        <div class="suggestions-toolbar">
          <button class="btn secondary" type="button" data-action="refresh-site-suggestions" ${disabled}>Opdatér</button>
          <button class="btn secondary" type="button" data-action="export-site-suggestions" ${!siteSuggestions.rows.length || siteSuggestions.loading ? "disabled" : ""}>Eksportér CSV</button>
        </div>
        <p role="status">${siteSuggestions.loading ? "Henter forslag…" : escapeHtml(siteSuggestions.notice)}</p>
        <p class="error" role="alert">${escapeHtml(siteSuggestions.error)}</p>
        ${rows ? `<div class="suggestions-table-wrap"><table class="suggestions-table"><thead><tr>
          <th scope="col" ${sortAttr("display_name")}><button type="button" data-action="sort-site-suggestions" data-sort-key="display_name">Brugernavn</button></th>
          <th scope="col" ${sortAttr("created_at")}><button type="button" data-action="sort-site-suggestions" data-sort-key="created_at">Tidspunkt</button></th>
          <th scope="col" ${sortAttr("message")}><button type="button" data-action="sort-site-suggestions" data-sort-key="message">Besked</button></th>
          <th scope="col">Handling</th>
        </tr></thead><tbody>${rows}</tbody></table></div>` : (!siteSuggestions.loading && !siteSuggestions.error ? '<p class="empty">Ingen forslag endnu.</p>' : "")}` : ""}
    </section>`;
  }

  async function refreshSiteSuggestions() {
    if (!state.user?.canManageRegistrations || siteSuggestions.loading) return;
    const request = ++siteSuggestions.request;
    siteSuggestions.loading = true; siteSuggestions.error = "";
    renderTeacher();
    try {
      const rows = await backend.listSiteSuggestions();
      if (request !== siteSuggestions.request || state.user?.role !== "teacher") return;
      siteSuggestions.rows = rows;
      siteSuggestions.notice = rows.length ? `${rows.length} forslag` : "Ingen forslag endnu.";
    } catch {
      if (request !== siteSuggestions.request) return;
      siteSuggestions.error = "Forslagene kunne ikke hentes. Tryk på Opdatér for at prøve igen.";
    } finally {
      if (request === siteSuggestions.request) {
        siteSuggestions.loading = false;
        if (state.user?.role === "teacher" && state.view === "teacher") renderTeacher();
      }
    }
  }

  function exportSiteSuggestionsCsv() {
    if (!siteSuggestions.rows.length) return;
    const escapeCsv = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const lines = [["Brugernavn", "Tidspunkt", "Besked"].map(escapeCsv).join(";")];
    sortedSiteSuggestions().forEach(row => {
      lines.push([
        row.display_name || "Gæst",
        new Intl.DateTimeFormat("da-DK", { dateStyle:"short", timeStyle:"short" }).format(new Date(row.created_at)),
        row.message || "",
      ].map(escapeCsv).join(";"));
    });
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type:"text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `jacobmatematik-forslag-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function refreshRegistrations() {
    if (!state.user?.canManageRegistrations || registrations.loading) return;
    const request = ++registrations.request;
    registrations.loading = true; registrations.error = "";
    renderTeacher();
    try {
      const rows = await backend.listSelfRegistered(registrations.search, registrations.offset);
      if (request !== registrations.request || state.user?.role !== "teacher") return;
      registrations.more = rows.length > 50;
      registrations.rows = rows.slice(0, 50);
    } catch {
      if (request !== registrations.request) return;
      registrations.error = "Oversigten kunne ikke hentes. Tryk på Opdatér for at prøve igen.";
    } finally {
      if (request === registrations.request) {
        registrations.loading = false;
        if (state.user?.role === "teacher" && state.view === "teacher") renderTeacher();
      }
    }
  }

  function renderTeacher() { if (isStudentView()) { state.view="student"; renderStudentHome(); return; } syncTrackedExercise();
    const classes = db.classes || [];
    const unassignedStudents = db.users.filter(user => user.role === "student" && user.classId == null);
    const showUnassigned = Boolean(state.user?.canManageRegistrations || unassignedStudents.length);
    const unassigned = showUnassigned && state.activeClassId === UNASSIGNED_CLASS_ID;
    const activeClass = unassigned ? { id:UNASSIGNED_CLASS_ID, name:"Uden klasse" } : classes.find(item => item.id === state.activeClassId) || classes[0];
    state.activeClassId = activeClass.id;
    const students = db.users.filter(user => user.role === "student" && inActiveClass(user));
    const selected = students.find(student => student.id === state.expandedStudent) || students[0] || null;
    state.expandedStudent = selected?.id || null;
    const allResults = students.flatMap(practiceResults), classCorrect = allResults.filter(item => item.correct).length;
    const classAccuracy = allResults.length ? Math.round(classCorrect / allResults.length * 100) : 0;
    const needsAttention = students.filter(student => Object.keys(TOPICS).some(topic => getStats(student,topic).status === "weak")).length;
    let studentDetail = `<div class="empty-class"><span class="empty-class-icon">＋</span><h2>Klassen har ingen elever endnu</h2><p>Brug knappen “Tilføj elev” ovenfor for at oprette klassens første elev.</p></div>`;

    if (unassigned) studentDetail = `<div class="empty-class"><h2>Ingen brugere uden klasse</h2><p>Nye selvoprettede brugere vises her med deres elevkort og statistik.</p></div>`;

    if (selected) {
      const current = getOverallStats(selected,20), progress = getProgress(selected), trend = getTrend(selected);
      const topicStats = Object.keys(TOPICS).map(topic => ({ topic, ...getStats(selected,topic) }));
      const ranked = [...topicStats].filter(item => item.count).sort((a,b) => (a.accuracy-a.avgTime/100)-(b.accuracy-b.avgTime/100));
      const challenge = ranked[0] || { topic:"multiplication", accuracy:0, avgTime:0, status:"new" };
      const strength = ranked[ranked.length-1] || challenge;
      const progressCopy = progress.direction === "up" ? `+${progress.delta} procentpoint` : progress.direction === "down" ? `${progress.delta} procentpoint` : "Stabilt niveau";
      const studentInsights = `<section class="insight-grid">
          <article class="focus-card"><span class="focus-icon">!</span><div><span class="eyebrow">Største udfordring</span><h3>${TOPICS[challenge.topic].name}</h3><p>${recommendationFor(challenge.topic)}</p><div class="evidence"><span>${Math.round(challenge.accuracy*100)} % rigtige</span><span>${challenge.avgTime.toFixed(1)} sek.</span></div></div></article>
          <article class="topic-performance"><div class="chart-title"><div><span>Emner</span><h3>Sikkerhed og tempo</h3></div><small>Seneste 20 pr. emne</small></div>
            ${topicStats.map(stat => { const pct=Math.round(stat.accuracy*100), cls=stat.status==="strong"?"strong":stat.status==="weak"?"weak":"medium"; const detailLabel=stat.topic==="multiplication"||stat.topic==="addition"?" · Se talpar →":stat.topic==="numbers"?" · Se antal →":stat.topic==="negatives"?" · Se fortegn →":MATRIX_DRILL_TOPICS.has(stat.topic)?" · Se heatmaps →":""; const content=`<div><strong>${TOPICS[stat.topic].name}</strong><small>${stat.count} svar · ${stat.count?stat.avgTime.toFixed(1):"—"} sek.${detailLabel}</small></div><div class="topic-meter"><span><i class="${cls}" style="width:${stat.count?pct:0}%"></i></span><b>${stat.count?pct+" %":"—"}</b></div>`; const topicRow=["numbers","addition","multiplication","tableDrill","divisionDrill","negatives"].includes(stat.topic) ? `<button class="topic-row topic-row-button ${state.teacherTopicDetail===stat.topic?"active":""}" data-report-topic="${stat.topic}" aria-expanded="${state.teacherTopicDetail===stat.topic}">${content}</button>` : `<div class="topic-row">${content}</div>`; return `<div class="topic-row-control">${topicRow}<button class="btn danger compact topic-reset" type="button" data-action="reset-topic-progress" data-reset-topic="${stat.topic}" data-reset-student="${selected.id}">Nulstil fremskridt</button></div>`; }).join("")}
          </article>
        </section>`;
      studentDetail = `
        <section class="student-profile-head"><div class="student-name"><span class="avatar large">${escapeHtml(selected.name.slice(0,1))}</span><div><span class="eyebrow">Elevprofil</span><h2>${escapeHtml(selected.name)}</h2><p>${selected.selfRegistered ? "Selvoprettet konto · resultater gemmes kun på elevens enhed." : summaryFor(selected)}</p></div></div><div class="student-profile-actions"><span class="progress-badge ${progress.direction}">${progress.direction==="up"?"↗":progress.direction==="down"?"↘":"→"} ${progressCopy}</span><label>Klasse<select data-student-class="${selected.id}">${selected.classId == null ? '<option value="" selected disabled>Uden klasse — vælg klasse</option>' : ""}${classes.map(item => `<option value="${item.id}" ${item.id===selected.classId?"selected":""}>${escapeHtml(item.name)}</option>`).join("")}</select></label></div><form id="student-profile-form" class="student-profile-editor" data-student-id="${escapeHtml(selected.id)}"><input type="hidden" name="studentId" value="${escapeHtml(selected.id)}"><div class="field"><label for="profile-student-name">Elevens navn</label><input id="profile-student-name" name="studentName" maxlength="60" value="${escapeHtml(selected.name)}" autocomplete="off" required></div><div class="field"><label for="profile-student-username">Brugernavn</label><input id="profile-student-username" name="studentUsername" maxlength="40" value="${escapeHtml(selected.username)}" autocomplete="off" autocapitalize="none" required></div><div class="field"><label for="profile-student-password">Adgangskode</label><input id="profile-student-password" name="studentPassword" type="password" maxlength="60" autocomplete="new-password" placeholder="Lad stå tomt for at beholde den nuværende"></div><button class="btn" type="submit">Gem elev</button><p id="student-profile-message" class="student-profile-message ${state.studentProfileNotice ? "success" : ""}" role="status">${escapeHtml(state.studentProfileNotice)}</p></form></section>

        ${selected.selfRegistered ? `<section class="local-data-panel" role="note"><strong>Kun lokal resultatlagring</strong><p>Denne konto er selvoprettet. Resultaterne kan derfor ikke ses her eller på klassens leaderboard — heller ikke når kontoen er placeret i en klasse. Brug en elevkonto oprettet via “Tilføj elev”, hvis du skal følge elevens arbejde.</p></section>` : ""}
        ${studentInsights}
        ${state.teacherTopicDetail === "tableDrill" ? renderTableDrillHistory(selected) : ""}
        ${state.teacherTopicDetail === "divisionDrill" ? renderDivisionDrillHistory(selected) : ""}

        <section class="student-kpis">
          <article><span>Seneste 20</span><strong>${Math.round(current.accuracy*100)} %</strong><small>korrekte svar</small></article>
          <article><span>Svartid</span><strong>${current.avgTime.toFixed(1)} s</strong><small>gennemsnit</small></article>
          <article><span>Stærkest</span><strong>${TOPICS[strength.topic].name}</strong><small>${Math.round(strength.accuracy*100)} % rigtige</small></article>
        </section>

        <section class="table-assignment letter-assignment" aria-labelledby="letter-assignment-title">
          <div class="table-assignment-head"><div><span class="eyebrow">Opgavestyring</span><h3 id="letter-assignment-title">Bogstavlæring til ${escapeHtml(selected.name)}</h3><p>Vælg de bogstaver, barnet må møde i øvelsen.</p></div><div class="table-assignment-actions"><button class="btn secondary compact" type="button" data-letter-all="${selected.id}">Vælg alle</button><button class="btn danger compact" type="button" data-action="reset-topic-progress" data-reset-topic="letters" data-reset-student="${selected.id}">Nulstil fremskridt</button></div></div>
          <div class="letter-assignment-choices">${LETTER_ITEMS.map(item => `<label class="letter-assignment-choice"><input type="checkbox" value="${item.letter}" data-letter-student="${selected.id}" ${selected.assignedLetters.includes(item.letter)?"checked":""}><span>${item.letter}</span><small>${escapeHtml(item.word)}</small></label>`).join("")}</div>
          <p class="table-selection-note"><strong class="letter-selection-count">${selected.assignedLetters.length}</strong> af ${LETTER_ITEMS.length} bogstaver valgt. Mindst ét bogstav skal være markeret.</p>
        </section>

        <section class="table-assignment" aria-labelledby="numbers-assignment-title">
          <div class="table-assignment-head"><div><span class="eyebrow">Opgavestyring</span><h3 id="numbers-assignment-title">Tallene til ${escapeHtml(selected.name)}</h3><p>Sæt flueben ved de tal fra 0 til 10, eleven skal tælle i øvelsen.</p></div><div class="table-assignment-actions"><button class="btn secondary compact" type="button" data-number-all="${selected.id}">Vælg alle</button><button class="btn danger compact" type="button" data-action="reset-topic-progress" data-reset-topic="numbers" data-reset-student="${selected.id}">Nulstil fremskridt</button></div></div>
          <div class="table-choices">${SMALL_TABLES.map(number => `<label class="table-choice"><input type="checkbox" value="${number}" data-number-student="${selected.id}" ${selected.assignedNumbers.includes(number)?"checked":""}><span>${number}</span><small>antal ${number}</small></label>`).join("")}</div>
          <p class="table-selection-note"><strong class="number-selection-count">${selected.assignedNumbers.length}</strong> af 11 tal valgt. Mindst ét tal skal være markeret.</p>
        </section>

        <section class="table-assignment" aria-labelledby="table-assignment-title">
          <div class="table-assignment-head"><div><span class="eyebrow">Opgavestyring</span><h3 id="table-assignment-title">Lille tabel til ${escapeHtml(selected.name)}</h3><p>Sæt flueben ved de tabeller, eleven skal møde. Det valgte tal står som første faktor.</p></div><div class="table-assignment-actions"><button class="btn secondary compact" type="button" data-table-all="${selected.id}">Vælg alle</button><button class="btn danger compact" type="button" data-action="reset-topic-progress" data-reset-topic="multiplication" data-reset-student="${selected.id}">Nulstil fremskridt</button></div></div>
          <div class="table-choices">${SMALL_TABLES.map(number => `<label class="table-choice"><input type="checkbox" value="${number}" data-table-student="${selected.id}" ${selected.assignedTables.includes(number)?"checked":""}><span>${number}</span><small>${number}-tabellen</small></label>`).join("")}</div>
          <p class="table-selection-note"><strong class="table-selection-count">${selected.assignedTables.length}</strong> af 11 tabeller valgt. Mindst én tabel skal være markeret.</p>
        </section>

        <section class="table-assignment addition-assignment" aria-labelledby="addition-assignment-title">
          <div class="table-assignment-head"><div><span class="eyebrow">Opgavestyring</span><h3 id="addition-assignment-title">Plusstykker til ${escapeHtml(selected.name)}</h3><p>Vælg hvilke tal eleven skal øve som både første og andet led.</p></div><div class="table-assignment-actions"><button class="btn danger compact" type="button" data-action="reset-topic-progress" data-reset-topic="addition" data-reset-student="${selected.id}">Nulstil fremskridt</button></div></div>
          <div class="addition-factor"><div class="addition-factor-head"><strong>Første led</strong><button class="btn secondary compact" type="button" data-addend-all="${selected.id}" data-addend-position="first">Vælg alle</button></div><div class="table-choices addition-choices">${SINGLE_DIGITS.map(number => `<label class="table-choice"><input type="checkbox" value="${number}" data-addend-student="${selected.id}" data-addend-position="first" ${selected.assignedAddends.includes(number)?"checked":""}><span>${number}</span><small>første led</small></label>`).join("")}</div><p class="table-selection-note"><strong class="addition-selection-count" data-addend-position="first">${selected.assignedAddends.length}</strong> af 10 tal valgt. Mindst ét tal skal være markeret.</p></div>
          <div class="addition-factor"><div class="addition-factor-head"><strong>Andet led</strong><button class="btn secondary compact" type="button" data-addend-all="${selected.id}" data-addend-position="second">Vælg alle</button></div><div class="table-choices addition-choices">${SINGLE_DIGITS.map(number => `<label class="table-choice"><input type="checkbox" value="${number}" data-addend-student="${selected.id}" data-addend-position="second" ${selected.assignedAddendSeconds.includes(number)?"checked":""}><span>${number}</span><small>andet led</small></label>`).join("")}</div><p class="table-selection-note"><strong class="addition-selection-count" data-addend-position="second">${selected.assignedAddendSeconds.length}</strong> af 10 tal valgt. Mindst ét tal skal være markeret.</p></div>
        </section>

        <section class="analytics-grid">
          <article class="chart-card"><div class="chart-title"><div><span>Fremskridt</span><h3>Rigtige svar over tid</h3></div><small>6 perioder</small></div>${accuracyChart(trend)}</article>
          <article class="chart-card"><div class="chart-title"><div><span>Tempo</span><h3>Svartid over tid</h3></div><small>Lavere er bedre</small></div>${timeChart(trend)}</article>
        </section>

        ${state.teacherTopicDetail === "numbers" ? renderNumbersDetail(selected) : ""}
        ${state.teacherTopicDetail === "addition" ? renderAdditionDetail(selected) : ""}
        ${state.teacherTopicDetail === "multiplication" ? renderMultiplicationDetail(selected) : ""}
        ${state.teacherTopicDetail === "negatives" ? renderNegativeDetail(selected) : ""}`;
    }

    app.innerHTML = `${header()}<div class="page teacher-page">
      <section class="dashboard-head"><div><span class="eyebrow">Lærerportal</span><h1>${escapeHtml(activeClass.name)} lige nu</h1><p>Følg udvikling, opdag udfordringer og vælg næste fokus.</p></div>${usingCentralDatabase ? `<div id="teacher-live-status" class="teacher-live-status online" role="status"><i aria-hidden="true"></i><span>Live · opdaterer automatisk</span></div>` : `<button class="btn secondary" data-action="reset-demo">Nulstil demodata</button>`}</section>
      <details class="teacher-practice"><summary>Prøv elevernes øvelser</summary><div class="teacher-practice-links"><button class="btn secondary" type="button" data-action="clock">Lær klokken</button><button class="btn secondary" type="button" data-action="ten-friends">Luigis 10’er-venner</button><button class="btn secondary" type="button" data-action="marley-addition">Godbidder til Marley</button><button class="btn secondary" type="button" data-action="plus-penalhus">Plus-penalhus</button><button class="btn secondary" type="button" data-action="learn-fractions">Lær brøkregning</button>${canPlayIncoming() ? `<button class="btn secondary" type="button" data-action="incoming">Incoming! Et spil om vinkler!</button>` : ""}</div></details>
      <section class="class-manager" aria-label="Klasser">
        <div class="class-manager-title"><div><span class="eyebrow">Dine klasser</span><strong>${classes.length} ${classes.length===1?"klasse":"klasser"}</strong></div><form id="class-form" class="class-form"><label class="sr-only" for="class-name">Navn på ny klasse</label><input id="class-name" name="className" maxlength="30" placeholder="fx 9.A" required><button class="btn" type="submit">Opret klasse</button></form></div>
        <div class="class-tabs" role="tablist">${classes.map(item => { const count=db.users.filter(user=>user.role==="student"&&user.classId===item.id).length; return `<button role="tab" aria-selected="${item.id===activeClass.id}" class="class-tab ${item.id===activeClass.id?"active":""}" data-class="${item.id}"><strong>${escapeHtml(item.name)}</strong><small>${count} ${count===1?"elev":"elever"}</small></button>`; }).join("")}${showUnassigned ? `<button role="tab" aria-selected="${unassigned}" class="class-tab ${unassigned ? "active" : ""}" data-class="${UNASSIGNED_CLASS_ID}"><strong>Uden klasse</strong><small>${unassignedStudents.length} ${unassignedStudents.length === 1 ? "elev" : "elever"}</small></button>` : ""}</div>
        <p id="class-error" class="class-error" role="alert"></p>
        <div class="student-manager-row">
          <div><strong>${unassigned ? "Elever uden klasse" : `Elever i ${escapeHtml(activeClass.name)}`}</strong><small>${selected ? `${escapeHtml(selected.name)} er valgt` : "Ingen elev er valgt"}</small></div>
          <div class="student-manager-buttons"><button class="btn secondary" type="button" data-action="toggle-class-rename-form" ${unassigned ? "disabled" : ""} aria-expanded="${state.classRenameFormOpen}">${state.classRenameFormOpen ? "Annuller" : "Omdøb klasse"}</button><button class="btn danger" type="button" data-action="delete-class" ${!unassigned && classes.length > 1 ? "" : "disabled"}>Slet klasse</button><button class="btn secondary" type="button" data-action="toggle-student-form" ${unassigned ? "disabled" : ""} aria-expanded="${state.studentFormOpen}">${state.studentFormOpen ? "Annuller" : "+ Tilføj elev"}</button><button class="btn danger" type="button" data-action="remove-student" ${selected ? "" : "disabled"}>Fjern elev</button></div>
        </div>
        ${state.classRenameFormOpen ? `<form id="class-rename-form" class="class-rename-form"><label class="sr-only" for="class-rename">Nyt klassenavn</label><input id="class-rename" name="className" maxlength="30" value="${escapeHtml(activeClass.name)}" required><button class="btn" type="submit">Gem navn</button><p id="class-rename-error" class="student-error" role="alert"></p></form>` : ""}
        ${state.studentFormOpen ? `<form id="student-form" class="student-form"><div class="field"><label for="student-name">Elevens navn</label><input id="student-name" name="studentName" maxlength="60" autocomplete="off" placeholder="fx Emma" required></div><div class="field"><label for="student-username">Brugernavn</label><input id="student-username" name="studentUsername" maxlength="40" autocomplete="off" autocapitalize="none" placeholder="fx emma8" required></div><div class="field"><label for="student-password">Adgangskode</label><input id="student-password" name="studentPassword" type="password" maxlength="60" autocomplete="new-password" placeholder="Vælg adgangskode" required></div><button class="btn" type="submit">Opret elev</button><p id="student-error" class="student-error" role="alert"></p></form>` : ""}
      </section>
      ${renderRegistrations()}
      ${renderSiteSuggestions()}
      <section class="class-kpis">
        <article><span>Elever</span><strong>${students.length}</strong><small>aktive profiler</small></article>
        <article><span>Besvarelser</span><strong>${allResults.length}</strong><small>registreret i alt</small></article>
        <article><span>${unassigned ? "Sikkerhed" : "Klassens sikkerhed"}</span><strong>${classAccuracy} %</strong><small>korrekte svar</small></article>
        <article class="${needsAttention ? "attention" : ""}"><span>Kræver blik</span><strong>${needsAttention}</strong><small>elever med udfordringer</small></article>
      </section>

      <section class="teacher-layout">
        <aside class="roster-panel"><div class="panel-title"><h2>Elever</h2><span>${students.length}</span></div><div class="roster-list">
          ${students.map(student => { const stats=getOverallStats(student,20), weak=Object.keys(TOPICS).some(topic=>getStats(student,topic).status==="weak"); return `<button class="roster-item ${student.id===selected?.id?"active":""}" data-student="${student.id}"><span class="avatar">${escapeHtml(student.name.slice(0,1))}</span><span><strong>${escapeHtml(student.name)}</strong><small>${Math.round(stats.accuracy*100)} % · ${stats.avgTime.toFixed(1)} sek.</small></span><i class="status-light ${weak?"weak":"good"}" aria-label="${weak?"Har udfordringer":"På rette spor"}"></i></button>`; }).join("")}
        </div></aside>
        <div class="teacher-detail">${studentDetail}</div>
      </section>
    </div>`;
    startTeacherLiveUpdates();
  }
  function renderLocalConsent() {
    app.innerHTML = `${header()}<div class="page"><section class="class-manager local-consent-card"><h1>Gem dine resultater på denne enhed</h1><p>Din bruger er selvoprettet. Dine resultater gemmes kun i denne browser, så du kan fortsætte næste gang. De sendes ikke til læreren eller vores server og følger ikke med til andre enheder.</p><p>Du kan slette resultaterne med “Slet data” under tårnet. De forsvinder også, hvis browserens webstedsdata slettes.</p><form id="local-consent-form"><label class="local-consent"><input type="checkbox" name="localConsent" required><span>Jeg giver samtykke til lokal lagring af mine resultater på denne enhed.</span></label><p id="local-consent-error" role="alert"></p><button class="btn" type="submit">Gem på denne enhed og fortsæt</button><button class="btn secondary" type="button" data-action="logout">Log ud</button></form></section></div>`;
  }
  // GA4 exercise events (analytics.js, consent-gated). Never sends names, emails or profile IDs.
  const TRACKED_VIEWS = { incoming:"Incoming! Et spil om vinkler!", clock:"Lær klokken", "marley-addition":"Godbidder til Marley", "plus-penalhus":"Plus-penalhus", "ten-friends":"Luigis 10’er-venner", skak:"Skak", angles:"Vinkler", "fraction-runner":"Brøk-løb", "learn-fractions":"Brøker", foodtruck:"Foodtruck", sandbox:"Sandkasse" };
  let trackedExercise = null;
  const snakeId = key => String(key).replace(/[^A-Za-z0-9]+/g, "_").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
  function currentTrackedExercise() {
    if (!state.user) return null;
    if (state.view === "exercise" && state.selectedTopic) {
      const key = state.selectedTopic;
      return { key:`exercise:${key}`, exercise_id:snakeId(key), exercise_name:key === "mixed" ? "Blandede opgaver" : (TOPICS[key]?.name || key) };
    }
    if (TRACKED_VIEWS[state.view]) return { key:`view:${state.view}`, exercise_id:snakeId(state.view), exercise_name:TRACKED_VIEWS[state.view] };
    return null;
  }
  function endTrackedExercise() {
    const session = trackedExercise; trackedExercise = null;
    if (!session) return;
    try {
      const results = (state.user === session.user ? state.user?.results?.slice(session.resultIndex) : []) || [];
      window.jmTrack?.(session.completed ? "exercise_complete" : "exercise_end", { exercise_id:session.exercise_id, exercise_name:session.exercise_name, tasks_answered:results.length, correct_answers:results.filter(result => result?.correct).length, duration_seconds:(Date.now() - session.startedAt) / 1000 });
    } catch (_) { /* Analytics must never break the app. */ }
  }
  function markTrackedExerciseComplete() { if (trackedExercise) trackedExercise.completed = true; }
  function syncTrackedExercise() {
    try {
      const next = currentTrackedExercise();
      if (trackedExercise && next?.key === trackedExercise.key && state.user === trackedExercise.user) return;
      endTrackedExercise();
      if (!next) return;
      trackedExercise = { ...next, user:state.user, resultIndex:state.user?.results?.length || 0, startedAt:Date.now(), completed:false };
      window.jmTrack?.("exercise_start", { exercise_id:next.exercise_id, exercise_name:next.exercise_name });
    } catch (_) { trackedExercise = null; }
  }
  function render() { syncTrackedExercise(); if (state.view !== "incoming") leaveIncoming(); if (state.view !== "equations") leaveEquations(); if (state.view !== "clock") leaveClock(); if (isLocalStudent() && !backend.hasLocalConsent()) { renderLocalConsent(); return; } if (state.view !== "marley-addition") leaveMarleyAddition(); if (state.view !== "plus-penalhus") leavePlusPenalhus(); if (state.view !== "ten-friends") leaveTenFriends(); if (state.view !== "learn-fractions") leaveFractionLesson(); if (state.view !== "skak") leaveSkak(); if (state.view !== "angles") leaveAngles(); if (state.view !== "fraction-runner") leaveRunner(); if (!state.user) renderLogin(); else if (state.view==="incoming") renderIncoming(); else if (state.view==="equations") renderEquations(); else if (state.view==="clock") renderClock(); else if (state.view==="sandbox") renderSandbox(); else if (state.view==="marley-addition") renderMarleyAddition(); else if (state.view==="plus-penalhus") renderPlusPenalhus(); else if (state.view==="ten-friends") renderTenFriends(); else if (state.view==="skak") renderSkak(); else if (state.view==="angles") renderAngles(); else if (state.view==="fraction-runner") renderRunner(); else if (state.view==="learn-fractions") renderFractionLesson(); else if (state.view==="foodtruck") renderFoodtruck(); else if (state.view==="marley") renderMarley(); else if (state.view==="teacher") renderTeacher(); else if (state.view==="exercise") newTask(); else if (state.view==="change-password") renderStudentPassword(); else renderStudentHome(); }

  document.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isStudentView() && ["registration-search-form", "student-profile-form", "class-form", "class-rename-form", "student-form"].includes(event.target.id)) return;
    if (event.target.id === "local-consent-form") {
      if (!isLocalStudent() || new FormData(event.target).get("localConsent") !== "on") return;
      try { backend.grantLocalConsent(); state.user.results = backend.readLocalProgress().results; render(); }
      catch { document.getElementById("local-consent-error").textContent = "Browseren tillader ikke lokal lagring. Aktivér lagring for siden og prøv igen."; }
      return;
    }
    if (event.target.id === "signup-form") {
      if (signupBusy || state.user) return;
      if (backend?.selfRegistrationEnabled !== true) {
        document.getElementById("login-error").textContent = "Brugeroprettelse er midlertidigt lukket.";
        return;
      }
      const data = new FormData(event.target), username = normalizeUsername(data.get("username")), password = String(data.get("password") || "");
      const error = document.getElementById("login-error");
      if (!usingCentralDatabase) { error.textContent="Brugeroprettelse kræver forbindelse til databasen."; return; }
      signupBusy = true;
      const buttons = [...event.target.querySelectorAll("button")];
      buttons.forEach(button => { button.disabled = true; });
      error.textContent = "";
      let created = false;
      try {
        await backend.signUp(username, password, data.get("localConsent") === "on");
        created = true;
        // Clear the password as soon as Auth has accepted the account.
        event.target.reset();
        const loaded = await backend.loadDatabase();
        db = normalizeDatabase(loaded.database, false);
        state.user = db.users.find(user => user.id === loaded.currentUserId);
        if (!state.user) throw new Error("Brugerprofilen mangler.");
        stopErlingAudio(); stopKaptajnAudio(); stopLuigiAudio();
        state.view = "student"; render();
      } catch (signupError) {
        if (created) {
          state.user = null; state.view = "login"; renderLogin();
          document.getElementById("login-error").textContent = "Din bruger er oprettet. Log ind for at fortsætte.";
        } else error.textContent = signupError.message || "Brugeren kunne ikke oprettes. Prøv igen.";
      } finally { signupBusy = false; buttons.forEach(button => { button.disabled = false; }); }
    } else if (event.target.id === "registration-search-form") {
      if (!state.user?.canManageRegistrations || registrations.loading) return;
      registrations.search = String(new FormData(event.target).get("search") || "").trim();
      registrations.offset = 0; registrations.rows = []; registrations.notice = "";
      await refreshRegistrations();
    } else if (event.target.dataset.registrationForm) {
      if (!state.user?.canManageRegistrations || registrations.loading) return;
      const studentId = event.target.dataset.registrationForm;
      const classId = String(new FormData(event.target).get("classId") || "");
      if (!db.classes.some(item => item.id === classId)) return;
      registrations.loading = true; registrations.error = ""; registrations.notice = "";
      const request = ++registrations.request;
      renderTeacher();
      let assigned = false;
      try {
        await remoteSaveQueue;
        await backend.assignSelfRegistered(studentId, classId);
        assigned = true;
        const loaded = await backend.loadDatabase();
        if (request !== registrations.request || state.user?.role !== "teacher") return;
        db = normalizeDatabase(loaded.database, false);
        state.user = db.users.find(user => user.id === loaded.currentUserId);
        state.activeClassId = classId; state.expandedStudent = studentId; state.teacherTopicDetail = null;
        registrations.notice = "Brugeren er placeret i klassen. Kontoens resultatlagring er uændret.";
        registrations.offset = 0;
      } catch {
        if (request !== registrations.request) return;
        registrations.error = assigned ? "Brugeren er placeret, men elevlisten kunne ikke genindlæses. Genindlæs siden." : "Brugeren kunne ikke placeres. Opdatér oversigten og prøv igen.";
      } finally {
        if (request === registrations.request) {
          registrations.loading = false;
          if (state.user?.role === "teacher") {
            if (!registrations.error) await refreshRegistrations();
            else renderTeacher();
          }
        }
      }
    } else if (event.target.id === "login-form") {
      const data = new FormData(event.target), username=normalizeUsername(data.get("username")), password=String(data.get("password"));
      const error = document.getElementById("login-error");
      try {
        if (usingCentralDatabase) {
          const loaded = await backend.signIn(username, password);
          db = normalizeDatabase(loaded.database, false);
          state.user = db.users.find(user => user.id === loaded.currentUserId);
        } else state.user = db.users.find(user => normalizeUsername(user.username) === username && user.password === password);
        if (!state.user) throw new Error("Brugeren blev ikke fundet.");
        if (usingCentralDatabase && state.user.role === "teacher") await save();
        stopErlingAudio(); stopKaptajnAudio(); stopLuigiAudio();
        state.view=state.user.role==="teacher"?"teacher":"student"; render();
      } catch (loginError) {
        error.textContent="Brugernavn eller adgangskode passer ikke.";
        console.error(loginError);
      }
    } else if (event.target.id === "student-password-form") {
      const data = new FormData(event.target);
      const currentPassword = String(data.get("currentPassword") || "");
      const newPassword = String(data.get("newPassword") || "");
      const confirmPassword = String(data.get("confirmPassword") || "");
      const error = document.getElementById("password-error");
      if (state.user.role !== "student") return;
      if (!usingCentralDatabase && currentPassword !== state.user.password) { error.textContent="Den nuværende adgangskode er ikke korrekt."; return; }
      if (!newPassword.length) { error.textContent="Skriv en ny adgangskode."; return; }
      if (newPassword !== confirmPassword) { error.textContent="De to nye adgangskoder er ikke ens."; return; }
      try {
        if (usingCentralDatabase) await backend.changeOwnPassword(state.user.username, currentPassword, newPassword);
        else { state.user.password = newPassword; await save(); }
        state.view="student"; renderStudentHome();
      } catch (passwordError) { error.textContent="Adgangskoden kunne ikke ændres. Kontrollér den nuværende adgangskode."; console.error(passwordError); }
    } else if (event.target.id === "student-profile-form") {
      const data = new FormData(event.target);
      const student = db.users.find(user => user.id === String(data.get("studentId") || "") && user.role === "student" && inActiveClass(user));
      const name = String(data.get("studentName") || "").trim();
      const username = normalizeUsername(data.get("studentUsername"));
      const password = String(data.get("studentPassword") || "");
      const message = document.getElementById("student-profile-message");
      message.classList.remove("success");
      if (state.user.role !== "teacher" || !student) { message.textContent="Eleven blev ikke fundet."; return; }
      if (!name || !username) { message.textContent="Navn og brugernavn skal udfyldes."; return; }
      if (!/^[a-zæøå0-9._-]{1,40}$/i.test(username)) { message.textContent="Brug 1–40 tegn: a–z, æ, ø, å, tal, punktum, bindestreg eller understregning."; return; }
      if (db.users.some(user => user.id !== student.id && normalizeUsername(user.username) === username)) { message.textContent="Brugernavnet er allerede i brug."; return; }
      try {
        if (usingCentralDatabase) {
          await backend.manageStudent("profile", { studentId:student.id, username, name, password });
        } else if (password) student.password=password;
        student.name=name; student.username=username; state.studentProfileNotice="Ændringerne er gemt."; await save(); renderTeacher();
      } catch (profileError) { message.textContent="Elevoplysningerne kunne ikke gemmes."; console.error(profileError); }
    } else if (event.target.id === "class-form") {
      const name = String(new FormData(event.target).get("className") || "").trim();
      const error = document.getElementById("class-error");
      if (!name) { error.textContent="Skriv et navn til klassen."; return; }
      if (db.classes.some(item => item.name.toLowerCase() === name.toLowerCase())) { error.textContent="Der findes allerede en klasse med det navn."; return; }
      const newClass = { id:`c-${Date.now().toString(36)}`, name };
      db.classes.push(newClass); state.activeClassId=newClass.id; state.expandedStudent=null; state.teacherTopicDetail=null; state.studentFormOpen=false; state.classRenameFormOpen=false; await save(); renderTeacher();
    } else if (event.target.id === "class-rename-form") {
      const name = String(new FormData(event.target).get("className") || "").trim();
      const error = document.getElementById("class-rename-error");
      const activeClass = db.classes.find(item => item.id === state.activeClassId);
      if (!activeClass || !name) { error.textContent="Skriv et navn til klassen."; return; }
      if (db.classes.some(item => item.id !== activeClass.id && item.name.toLowerCase() === name.toLowerCase())) { error.textContent="Der findes allerede en klasse med det navn."; return; }
      activeClass.name=name; state.classRenameFormOpen=false; await save(); renderTeacher();
    } else if (event.target.id === "student-form") {
      const data = new FormData(event.target);
      const name = String(data.get("studentName") || "").trim();
      const username = normalizeUsername(data.get("studentUsername"));
      const password = String(data.get("studentPassword") || "");
      const error = document.getElementById("student-error");
      if (!name || !username || !password) { error.textContent="Udfyld navn, brugernavn og adgangskode."; return; }
      if (!/^[a-zæøå0-9._-]{1,40}$/i.test(username)) { error.textContent="Brug 1–40 tegn: a–z, æ, ø, å, tal, punktum, bindestreg eller understregning."; return; }
      if (db.users.some(user => normalizeUsername(user.username) === username)) { error.textContent="Brugernavnet er allerede i brug."; return; }
      try {
        const remoteStudent = usingCentralDatabase ? await backend.manageStudent("create", { username, password, name }) : null;
        const newStudent = { id:remoteStudent?.id || `s-${Date.now().toString(36)}`, classId:state.activeClassId, role:"student", username, ...(usingCentralDatabase ? {} : { password }), name, results:[], assignedLetters:[...LETTER_KEYS], assignedNumbers:[...SMALL_TABLES], assignedTables:[...SMALL_TABLES], assignedAddends:[...SINGLE_DIGITS], assignedAddendSeconds:[...SINGLE_DIGITS] };
        db.users.push(newStudent); state.expandedStudent=newStudent.id; state.teacherTopicDetail=null; state.studentFormOpen=false; await save(); renderTeacher();
      } catch (studentError) { error.textContent="Eleven kunne ikke oprettes. Brugernavnet kan allerede være i brug."; console.error(studentError); }
    } else if (event.target.id === "division-lollipop-form") await submitDivisionLollipop();
    else if (event.target.id === "column-addition-answer-form") await submitColumnAdditionAnswer();
    else if (event.target.id === "answer-form") await submitAnswer(new FormData(event.target).get("answer"));
  });
  document.addEventListener("click", async (event) => {
    if (event.target.closest("[data-obbe-shout]")) {
      stopErlingAudio(); stopKaptajnAudio(); stopLuigiAudio();
      return;
    }
    const subtractionKeyButton=event.target.closest("[data-subtraction-key]"), borrowTenButton=event.target.closest("[data-borrow-ten]"), lollipopKeyButton=event.target.closest("[data-lollipop-key]"), pullDigitButton=event.target.closest("[data-pull-digit]"), additionKeyButton=event.target.closest("[data-addition-key]"), additionTokenButton=event.target.closest("[data-addition-token]"), additionDropButton=event.target.closest("[data-addition-drop]"), multiplicationSourceButton=event.target.closest("[data-multiply-source]"), multiplicationTargetButton=event.target.closest("[data-multiply-target]"), keyButton=event.target.closest("[data-key]"), luigiButton=event.target.closest("[data-luigi-surprise]"), luigiAudioButton=event.target.closest("[data-luigi-audio]"), erlingButton=event.target.closest("[data-erling-audio]"), kaptajnButton=event.target.closest("[data-kaptajn-audio]"), letterChoiceButton=event.target.closest("[data-letter-answer]"), letterContinueButton=event.target.closest("[data-letter-continue]"), letterAudioButton=event.target.closest("[data-letter-audio]"), drillModeButton=event.target.closest("[data-drill-mode]"), subtractionModeButton=event.target.closest("[data-subtraction-mode]"), topicButton=event.target.closest("[data-topic]"), actionButton=event.target.closest("[data-action]"), studentButton=event.target.closest("[data-student]"), classButton=event.target.closest("[data-class]"), tableAllButton=event.target.closest("[data-table-all]"), numberAllButton=event.target.closest("[data-number-all]"), letterAllButton=event.target.closest("[data-letter-all]"), addendAllButton=event.target.closest("[data-addend-all]"), reportTopicButton=event.target.closest("[data-report-topic]");
    if (isStudentView() && (studentButton || classButton || tableAllButton || numberAllButton || letterAllButton || addendAllButton || reportTopicButton || ["open-registration-profile", "toggle-registrations", "refresh-registrations", "previous-registrations", "next-registrations", "toggle-site-suggestions", "refresh-site-suggestions", "export-site-suggestions", "sort-site-suggestions", "delete-site-suggestion", "close-topic-detail", "toggle-class-rename-form", "delete-class", "reset-topic-progress", "toggle-student-form", "remove-student", "reset-demo"].includes(actionButton?.dataset.action))) return;
    if (subtractionKeyButton) { await handleBorrowingSubtractionKey(subtractionKeyButton.dataset.subtractionKey); return; }
    if (borrowTenButton && event.detail === 0) { completeBorrowingSubtractionBorrow(); return; }
    if (lollipopKeyButton) { handleDivisionLollipopKey(lollipopKeyButton.dataset.lollipopKey); return; }
    if (pullDigitButton && event.detail === 0) { completeDivisionLollipopPull(); return; }
    if (additionKeyButton && state.task?.topic === "additionColumn") { handleColumnAdditionKey(additionKeyButton.dataset.additionKey); return; }
    if (additionTokenButton && state.task?.topic === "additionColumn" && event.detail === 0) {
      if (!additionTokenButton.disabled) { state.task.selectedToken=additionTokenButton.dataset.additionToken; state.task.stepError=""; renderColumnAddition(); }
      return;
    }
    if (additionDropButton && state.task?.topic === "additionColumn") {
      if (state.task.selectedToken) completeColumnAdditionDrop(state.task.selectedToken,additionDropButton.dataset.additionDrop);
      return;
    }
    if (multiplicationSourceButton && state.task?.topic === "multiplicationColumn") {
      if (event.detail === 0) selectColumnMultiplicationSource(multiplicationSourceButton.dataset.multiplySource);
      return;
    }
    if (multiplicationTargetButton && state.task?.topic === "multiplicationColumn") {
      if (state.task.selectedSource) completeColumnMultiplicationDrop(state.task.selectedSource,multiplicationTargetButton.dataset.multiplyTarget);
      return;
    }
    if (keyButton) { handleKeypad(keyButton.dataset.key); return; }
    if (luigiButton) { triggerLuigiSurprise(luigiButton); return; }
    if (luigiAudioButton) { playLuigiAudio(luigiAudioButton); return; }
    if (erlingButton) { playErlingAudio(erlingButton); return; }
    if (kaptajnButton) { playKaptajnAudio(kaptajnButton); return; }
    if (letterAudioButton && state.task?.topic === "letters") { letterAudioButton.classList.remove("needs-tap"); playLetterLearningAudio(); return; }
    if (letterContinueButton && state.task?.topic === "letters") { stopLetterLearningAudio(); state.task.phase="image-choice"; state.taskStartedAt=Date.now(); renderLetterExercise(); return; }
    if (letterChoiceButton) { submitLetterAnswer(letterChoiceButton.dataset.letterAnswer); return; }
    if (drillModeButton && state.matrixDrill && !state.matrixDrill.completedAt) {
      state.matrixDrill.confirmationMode=drillModeButton.dataset.drillMode === "auto" ? "auto" : "enter";
      renderMatrixDrill();
      return;
    }
    if (subtractionModeButton && state.task?.topic === "subtractionDrill" && !state.answered) {
      state.subtractionConfirmationMode=subtractionModeButton.dataset.subtractionMode === "auto" ? "auto" : "enter";
      renderExercise();
      return;
    }
    if (topicButton) {
      leaveFractionLesson();
      if (isGuest() && !GUEST_TOPICS.has(topicButton.dataset.topic)) return;
      clearDivisionLollipopDrag();
      clearBorrowingSubtractionDrag();
      clearColumnAdditionDrag(); clearColumnMultiplicationDrag();
      state.subtractionDrillTroubles=null;
      if (state.matrixDrill && !state.matrixDrill.finalizedAt) await finalizeMatrixDrillSession("abandoned");
      if (MATRIX_DRILL_TOPICS.has(topicButton.dataset.topic)) { startMatrixDrill(topicButton.dataset.topic); return; }
      if (topicButton.dataset.topic === "divisionLollipops") divisionLollipopDeck=[];
      if (topicButton.dataset.topic === "subtractionBorrowing") { borrowingSubtractionDeck=[]; borrowingSubtractionFirstTask=true; }
      stopMatrixDrillTimer(); state.matrixDrill=null; state.selectedTopic=topicButton.dataset.topic; state.questionNumber=1; state.sessionCorrect=0; state.sessionAnswers=[]; state.view="exercise"; newTask();
    }
    if (studentButton) { state.expandedStudent=studentButton.dataset.student; state.teacherTopicDetail=null; state.studentProfileNotice=""; renderTeacher(); }
    if (classButton) { state.activeClassId=classButton.dataset.class; state.expandedStudent=null; state.teacherTopicDetail=null; state.studentFormOpen=false; state.classRenameFormOpen=false; state.studentProfileNotice=""; renderTeacher(); return; }
    if (tableAllButton) { const student=db.users.find(user=>user.id===tableAllButton.dataset.tableAll); if (student) { student.assignedTables=[...SMALL_TABLES]; save(); renderTeacher(); } return; }
    if (numberAllButton) { const student=db.users.find(user=>user.id===numberAllButton.dataset.numberAll); if (student) { student.assignedNumbers=[...SMALL_TABLES]; save(); renderTeacher(); } return; }
    if (letterAllButton) { const student=db.users.find(user=>user.id===letterAllButton.dataset.letterAll); if (student) { student.assignedLetters=[...LETTER_KEYS]; save(); renderTeacher(); } return; }
    if (addendAllButton) { const student=db.users.find(user=>user.id===addendAllButton.dataset.addendAll); if (student) { addendAllButton.dataset.addendPosition === "second" ? student.assignedAddendSeconds=[...SINGLE_DIGITS] : student.assignedAddends=[...SINGLE_DIGITS]; save(); renderTeacher(); } return; }
    if (reportTopicButton) { state.teacherTopicDetail=reportTopicButton.dataset.reportTopic; renderTeacher(); return; }
    if (!actionButton) return;
    const action=actionButton.dataset.action;
    if (action === "home" || action === "logout" || action === "change-password") closeNegativeNumberLine();

    if (action === "delete-account") {
      openDeleteAccountDialog();
      return;
    }
    if (action === "close-delete-account") {
      document.getElementById("delete-account-dialog")?.close();
      document.getElementById("delete-account-dialog")?.remove();
      return;
    }
    if (action === "confirm-delete-account") {
      const dialog = document.getElementById("delete-account-dialog");
      const status = dialog?.querySelector("#delete-account-error");
      const username = dialog?.querySelector("#delete-account-username")?.value || "";
      const password = dialog?.querySelector("#delete-account-password")?.value || "";
      const own = String(state.user?.username || "").trim().normalize("NFC").toLowerCase();
      if (username.trim().normalize("NFC").toLowerCase() !== own) {
        if (status) status.textContent = window.JacobLang?.get?.() === "en" ? "Type your own username." : "Skriv dit eget brugernavn.";
        return;
      }
      actionButton.disabled = true;
      try {
        await backend.deleteOwnAccount(username, password);
        location.replace("/slet-konto.html?slettet=1");
      } catch (error) {
        if (status) status.textContent = error instanceof Error ? error.message : "Kontoen kunne ikke slettes. Prøv igen.";
        actionButton.disabled = false;
      }
      return;
    }

    if (action === "exercise-leaderboard") {
      await openExerciseLeaderboard(actionButton.dataset.leaderboardTopic);
      return;
    }

    if (action === "practice-subtraction-troubles") {
      if (state.task?.topic !== "subtractionDrill") return;
      const facts=subtractionDrillTroubleFacts(state.user);
      if (!facts.length) return;
      state.subtractionDrillTroubles=facts.slice(0,3).map(fact=>fact.key);
      state.questionNumber=1; state.sessionCorrect=0; state.sessionAnswers=[];
      newTask();
      return;
    }
    if (action === "stop-subtraction-troubles") {
      state.subtractionDrillTroubles=null;
      state.questionNumber=1; state.sessionCorrect=0; state.sessionAnswers=[];
      if (state.view === "exercise" && state.selectedTopic === "subtractionDrill") newTask();
      else { state.task=null; state.view="student"; renderStudentHome(); }
      return;
    }
    if (action === "close-exercise-leaderboard") {
      closeExerciseLeaderboard();
      return;
    }

    if (["leaderboard-join","leaderboard-decline","leaderboard-leave"].includes(action)) {
      if (!usingCentralDatabase || state.user?.role !== "student" || !backend?.setPracticeLeaderboardConsent) return;
      const currentRank=Number(actionButton.dataset.rank || practiceLeaderboard.status?.prospectiveRank || 0) || null;
      actionButton.disabled=true;
      try {
        if (action === "leaderboard-join") await backend.setPracticeLeaderboardConsent(true,currentRank);
        else await backend.setPracticeLeaderboardConsent(false,currentRank);
        closePracticeLeaderboardPrompt();
        await refreshPracticeLeaderboard({ prompt:false });
      } catch (error) {
        actionButton.disabled=false;
        console.error("Leaderboard-valget kunne ikke gemmes",error);
      }
      return;
    }

    if (action === "sandbox") {
      leaveIncoming();
      event.preventDefault();
      if (!canUseSandbox() || switchingJacobView) return;
      switchingJacobView=true;
      const userId=state.user.id;
      try {
        if (state.matrixDrill && !state.matrixDrill.finalizedAt) await finalizeMatrixDrillSession("abandoned");
        if (state.user?.id !== userId || !canUseSandbox()) return;
        leaveMarleyAddition(); leavePlusPenalhus(); leaveTenFriends(); leaveSkak(); leaveAngles(); leaveRunner(); leaveFractionLesson(); leaveFoodtruck();
        disposeMarley?.(); disposeMarley=null;
        stopMatrixDrillTimer(); stopTeacherLiveUpdates();
        stopErlingAudio(); stopKaptajnAudio(); stopLuigiAudio(); stopLetterLearningAudio();
        clearDivisionLollipopDrag(); clearBorrowingSubtractionDrag(); clearColumnAdditionDrag(); clearColumnMultiplicationDrag();
        moduleReturnView=null; state.task=null; state.matrixDrill=null; state.view="sandbox";
        render(); window.scrollTo(0,0);
      } finally { switchingJacobView=false; }
      return;
    }
    if (action === "marley") {
      leaveIncoming();
      if (!isFractionTester()) return;
      leaveMarleyAddition(); leavePlusPenalhus(); leaveTenFriends(); leaveSkak(); leaveAngles(); leaveRunner(); leaveFractionLesson(); leaveFoodtruck(); stopTeacherLiveUpdates();
      moduleReturnView=state.view === "sandbox" ? "sandbox" : null;
      state.view="marley"; renderMarley(); window.scrollTo(0,0); return;
    }
    if (["incoming", "equations", "clock", "ten-friends", "marley-addition", "plus-penalhus", "skak", "angles", "fraction-runner"].includes(action)) {
      event.preventDefault();
      const allowed=action === "incoming" ? canPlayIncoming : action === "equations" ? isFractionTester : action === "clock" ? canLearnClock : action === "marley-addition" ? canPlayMarleyAddition : action === "plus-penalhus" ? canPlayPlusPenalhus : action === "skak" ? canPlaySkak : action === "angles" ? canLearnAngles : action === "fraction-runner" ? canPlayRunner : canPlayTenFriends;
      const anglesStart=action === "angles" ? (actionButton.dataset.anglesStart || null) : null;
      // Re-open angles from sandbox with another start target even if already on the angles view.
      if (!allowed() || switchingJacobView) return;
      if (state.view === action && !(action === "angles" && anglesStart)) return;
      switchingJacobView=true;
      const userId=state.user.id;
      try {
        if (state.matrixDrill && !state.matrixDrill.finalizedAt) await finalizeMatrixDrillSession("abandoned");
        if (state.user?.id !== userId || !allowed()) return;
        leaveFractionLesson(); leaveFoodtruck(); disposeMarley?.(); disposeMarley=null; stopMatrixDrillTimer(); stopTeacherLiveUpdates();
        stopErlingAudio(); stopKaptajnAudio(); stopLuigiAudio(); stopLetterLearningAudio();
        clearDivisionLollipopDrag(); clearBorrowingSubtractionDrag(); clearColumnAdditionDrag(); clearColumnMultiplicationDrag();
        moduleReturnView=state.view === "sandbox" ? "sandbox" : null;
        if (action === "angles") state.anglesStart = anglesStart;
        state.task=null; state.matrixDrill=null; state.view=action;
        render(); window.scrollTo(0,0);
      } finally { switchingJacobView=false; }
      return;
    }
    if (["logout", "home", "change-password", "foodtruck", "learn-fractions", "toggle-jacob-view", "student-view", "exit-student-view"].includes(action)) { leaveIncoming(); leaveMarleyAddition(); leavePlusPenalhus(); leaveTenFriends(); leaveSkak(); leaveAngles(); leaveRunner(); }
    if (["student-view", "exit-student-view", "toggle-jacob-view", "learn-fractions"].includes(action)) {
      event.preventDefault();
      const allowed=() => action === "learn-fractions" ? canLearnFractions() : ["student-view", "exit-student-view"].includes(action) ? isJacobProfile() : isFractionTester();
      if (!allowed() || switchingJacobView) return;
      switchingJacobView=true;
      const userId=state.user.id;
      try {
        if (state.matrixDrill && !state.matrixDrill.finalizedAt) await finalizeMatrixDrillSession("abandoned");
        if (state.user?.id !== userId || !allowed()) return;
        leaveFractionLesson(); leaveFoodtruck(); disposeMarley?.(); disposeMarley=null; stopMatrixDrillTimer(); stopTeacherLiveUpdates();
        stopErlingAudio(); stopKaptajnAudio(); stopLuigiAudio(); stopLetterLearningAudio();
        clearDivisionLollipopDrag(); clearBorrowingSubtractionDrag(); clearColumnAdditionDrag(); clearColumnMultiplicationDrag();
        state.task=null; state.matrixDrill=null;
        moduleReturnView=null;
        if (["student-view", "exit-student-view"].includes(action)) {
          closeExerciseLeaderboard(); closePracticeLeaderboardPrompt();
          window.JacobStudentView.bind(state.user, () => document.dispatchEvent(new CustomEvent("jm-exit-student-view")));
          window.JacobStudentView.set(action === "student-view");
        }
        jacobFrontend=action === "student-view" ? true : action === "exit-student-view" ? false : action === "learn-fractions" ? (isFractionTester() || isStudentView()) : !jacobFrontend;
        state.view=action === "learn-fractions" ? "learn-fractions" : jacobFrontend ? "student" : "teacher";
        render(); window.scrollTo(0,0);
      } finally { switchingJacobView=false; }
      return;
    }
    if (["logout", "home", "change-password", "foodtruck", "foodtruck-home"].includes(action)) { leaveFractionLesson(); disposeMarley?.(); disposeMarley=null; }
    if (action === "logout") { jacobFrontend=false; moduleReturnView=null; }
    if (action === "foodtruck") {
      event.preventDefault();
      if (!state.user || isGuest() || state.view === "foodtruck") return;
      if (state.matrixDrill && !state.matrixDrill.finalizedAt) await finalizeMatrixDrillSession("abandoned");
      stopMatrixDrillTimer(); clearDivisionLollipopDrag(); clearBorrowingSubtractionDrag(); clearColumnAdditionDrag(); clearColumnMultiplicationDrag();
      state.matrixDrill=null; state.task=null; state.view="foodtruck";
      renderFoodtruck(); window.scrollTo(0,0); return;
    }
    if (action === "foodtruck-home") {
      leaveFoodtruck(); state.view=state.user?.role === "teacher" && !jacobFrontend ? "teacher" : "student";
      render(); window.scrollTo(0,0); return;
    }
    if (["logout", "home", "change-password"].includes(action)) leaveFoodtruck();
    if (action === "delete-local-results") {
      if (!isLocalStudent() || !window.confirm("Vil du slette alle dine resultater, tårnets fremskridt og din Erling-highscore fra denne enhed? Det kan ikke fortrydes. Din konto beholdes.")) return;
      try {
        backend.clearLocalProgress();
        Object.assign(state.user, { results:[] });
        Object.assign(state, { task:null, matrixDrill:null, subtractionDrillTroubles:null, sessionAnswers:[], sessionCorrect:0, questionNumber:1 });
        renderStudentHome();
        document.getElementById("local-data-status").textContent = "Dine resultater er slettet fra denne enhed.";
      } catch { document.getElementById("local-data-status").textContent = "Data kunne ikke slettes. Prøv igen."; }
      return;
    }
    if (action === "guest-login" && !state.user && !signupBusy) {
      stopErlingAudio(); stopKaptajnAudio(); stopLuigiAudio(); stopLetterLearningAudio();
      state.user=createGuest();
      state.view="student";
      state.task=null;
      state.matrixDrill=null;
      state.sessionAnswers=[];
      state.sessionCorrect=0;
      state.questionNumber=1;
      renderStudentHome();
      window.scrollTo(0,0);
      return;
    }
    if (["show-signup", "show-login"].includes(action) && !state.user && !signupBusy) { state.view = action === "show-signup" && backend?.selfRegistrationEnabled === true ? "signup" : "login"; renderLogin(); return; }
    if (action === "open-registration-profile") {
      if (!state.user?.canManageRegistrations || registrations.loading) return;
      const teacherId = state.user.id;
      registrations.loading = true;
      try {
        await remoteSaveQueue;
        const loaded = await backend.loadDatabase();
        if (state.user?.id !== teacherId) return;
        db = normalizeDatabase(loaded.database, false);
        state.user = db.users.find(user => user.id === loaded.currentUserId);
        const student = db.users.find(user => user.id === actionButton.dataset.registrationStudent && user.role === "student");
        if (!student) throw new Error("Eleven blev ikke fundet.");
        state.activeClassId = student.classId ?? UNASSIGNED_CLASS_ID;
        state.expandedStudent = student.id; state.teacherTopicDetail = null;
        state.studentFormOpen = false; state.classRenameFormOpen = false; state.studentProfileNotice = "";
        registrations.error = "";
      } catch {
        registrations.error = "Elevkortet kunne ikke hentes. Prøv igen.";
      } finally {
        registrations.loading = false;
        if (state.user?.id === teacherId) {
          renderTeacher();
          if (!registrations.error) document.querySelector(".teacher-layout")?.scrollIntoView({ behavior:"smooth", block:"start" });
        }
      }
      return;
    }
    if (["toggle-registrations", "refresh-registrations", "previous-registrations", "next-registrations"].includes(action)) {
      if (!state.user?.canManageRegistrations || registrations.loading) return;
      if (action === "toggle-registrations") registrations.open = !registrations.open;
      if (action === "previous-registrations") registrations.offset = Math.max(0, registrations.offset - 50);
      if (action === "next-registrations" && registrations.more) registrations.offset += 50;
      registrations.notice = "";
      if (registrations.open) await refreshRegistrations(); else renderTeacher();
      return;
    }
    if (["toggle-site-suggestions", "refresh-site-suggestions", "export-site-suggestions", "sort-site-suggestions", "delete-site-suggestion"].includes(action)) {
      if (!state.user?.canManageRegistrations) return;
      if (action === "toggle-site-suggestions") {
        if (siteSuggestions.loading) return;
        siteSuggestions.open = !siteSuggestions.open;
        siteSuggestions.notice = "";
        if (siteSuggestions.open) await refreshSiteSuggestions(); else renderTeacher();
        return;
      }
      if (action === "refresh-site-suggestions") {
        if (siteSuggestions.loading) return;
        await refreshSiteSuggestions();
        return;
      }
      if (action === "export-site-suggestions") {
        exportSiteSuggestionsCsv();
        return;
      }
      if (action === "sort-site-suggestions") {
        const key = actionButton.dataset.sortKey;
        if (!["display_name", "created_at", "message"].includes(key)) return;
        if (siteSuggestions.sortKey === key) siteSuggestions.sortDir = siteSuggestions.sortDir === "asc" ? "desc" : "asc";
        else { siteSuggestions.sortKey = key; siteSuggestions.sortDir = key === "created_at" ? "desc" : "asc"; }
        renderTeacher();
        return;
      }
      if (action === "delete-site-suggestion") {
        if (siteSuggestions.loading) return;
        const id = actionButton.dataset.suggestionId;
        if (!id || !confirm("Slet dette forslag permanent?")) return;
        siteSuggestions.loading = true; siteSuggestions.error = "";
        renderTeacher();
        try {
          await backend.deleteSiteSuggestion(id);
          siteSuggestions.rows = siteSuggestions.rows.filter(row => row.id !== id);
          siteSuggestions.notice = "Forslaget er slettet.";
        } catch {
          siteSuggestions.error = "Forslaget kunne ikke slettes. Prøv igen.";
        } finally {
          siteSuggestions.loading = false;
          if (state.user?.role === "teacher" && state.view === "teacher") renderTeacher();
        }
        return;
      }
    }
    if (action === "logout") {
      registrations.request++;
      Object.assign(registrations, { open:false, rows:[], search:"", offset:0, more:false, loading:false, error:"", notice:"" });
      siteSuggestions.request++;
      Object.assign(siteSuggestions, { open:false, rows:[], loading:false, error:"", notice:"", sortKey:"created_at", sortDir:"desc" });
    }
    if (action==="logout") { closeExerciseLeaderboard(); closePracticeLeaderboardPrompt(); practiceLeaderboard.request++; Object.assign(practiceLeaderboard,{rows:[],status:null,loading:false,promptOpen:false}); clearDivisionLollipopDrag(); clearBorrowingSubtractionDrag(); clearColumnAdditionDrag(); clearColumnMultiplicationDrag(); if (state.matrixDrill && !state.matrixDrill.finalizedAt) await finalizeMatrixDrillSession("abandoned"); stopMatrixDrillTimer(); stopTeacherLiveUpdates(); window.JacobStudentView?.set(false); if (usingCentralDatabase && !isGuest()) await backend.signOut(); Object.assign(state,{user:null,view:"login",task:null,matrixDrill:null,subtractionDrillTroubles:null,sessionAnswers:[],sessionCorrect:0}); renderLogin(); }
    if (action==="change-password" && state.user.role==="student") { state.view="change-password"; renderStudentPassword(); }
    if (action==="home") { clearDivisionLollipopDrag(); clearBorrowingSubtractionDrag(); clearColumnAdditionDrag(); clearColumnMultiplicationDrag(); if (state.matrixDrill && !state.matrixDrill.finalizedAt) await finalizeMatrixDrillSession("abandoned"); stopMatrixDrillTimer(); state.matrixDrill=null; state.subtractionDrillTroubles=null; state.task=null; state.view="student"; renderStudentHome(); }
    if (action==="subtraction-cannot" && state.task?.topic === "subtractionBorrowing") { startBorrowingSubtraction(); return; }
    if (action==="next-subtraction" && state.task?.topic === "subtractionBorrowing" && state.answered) { state.questionNumber++; newTask(); return; }
    if (action==="next-column-addition" && state.task?.topic === "additionColumn" && state.answered) { state.questionNumber++; newTask(); return; }
    if (action==="retry-column-multiplication" && state.task?.topic === "multiplicationColumn" && state.task.stepIndex===13 && !state.answered) {
      void completeColumnMultiplicationTask(); return;
    }
    if (action==="next-column-multiplication" && state.task?.topic === "multiplicationColumn" && state.answered) {
      state.questionNumber++; newTask(); return;
    }
    if (action==="next-division-lollipop" && state.task?.topic === "divisionLollipops" && state.answered) { state.questionNumber++; newTask(); }
    if (action==="toggle-exercise-timer" && state.matrixDrill) {
      state.showExerciseTimer=!state.showExerciseTimer;
      try { sessionStorage.setItem(TIMER_VISIBILITY_KEY,String(state.showExerciseTimer)); }
      catch { /* Indstillingen gælder stadig i den aktuelle sidevisning. */ }
      renderMatrixDrill();
    }
    if (["restart-table-drill","restart-division-drill"].includes(action)) {
      const topic=action === "restart-division-drill" ? "divisionDrill" : "tableDrill";
      if (state.matrixDrill && !state.matrixDrill.finalizedAt) await finalizeMatrixDrillSession(state.matrixDrill.completedAt ? "completed" : "abandoned");
      startMatrixDrill(topic);
    }
    if (action==="practice-previous-table-troubles" && state.matrixDrill?.topic === "tableDrill") {
      const drill=state.matrixDrill;
      const pairs=previousTableDrillTroublePairs(state.user,drill.sessionId);
      if (pairs.length) {
        if (!drill.finalizedAt && Object.keys(drill.roundResults).length) await finalizeMatrixDrillSession(drill.completedAt ? "completed" : "abandoned");
        else stopMatrixDrillTimer();
        startMatrixDrill("tableDrill",{pairs,confirmationMode:drill.confirmationMode,previousTroubles:true});
      }
    }
    if (["practice-table-troubles","practice-division-troubles"].includes(action) && state.matrixDrill) {
      const drill=state.matrixDrill;
      const pairs=drill.topic === "tableDrill" && drill.troubleRound
        ? previousTableDrillTroublePairs(state.user)
        : Object.entries(drill.roundResults).filter(([,attempt])=>!attempt.correct || attempt.responseTime>=4).map(([key])=>matrixDrillPairFromKey(drill,key)).filter(Boolean);
      if (pairs.length) startMatrixDrill(drill.topic,{pairs,cells:drill.cells,confirmationMode:drill.confirmationMode,layout:drill.layout,previousTroubles:drill.previousTroubleRound});
    }
    if (action==="continue-after-correction") { state.questionNumber++; newTask(); }
    if (action==="close-topic-detail") { state.teacherTopicDetail=null; renderTeacher(); }
    if (action==="toggle-class-rename-form") { state.classRenameFormOpen=!state.classRenameFormOpen; state.studentFormOpen=false; renderTeacher(); if (state.classRenameFormOpen) document.getElementById("class-rename")?.focus(); }
    if (action==="delete-class") {
      const activeClass=db.classes.find(item=>item.id===state.activeClassId);
      if (!activeClass || db.classes.length <= 1) return;
      const classStudents=db.users.filter(user=>user.role==="student" && user.classId===activeClass.id), studentCount=classStudents.length;
      if (confirm(`Vil du slette ${activeClass.name}? ${studentCount} ${studentCount===1?"elev":"elever"} og deres fremskridt slettes permanent.`)) {
        try {
          if (usingCentralDatabase) for (const student of classStudents) await backend.manageStudent("delete", { studentId:student.id });
          db.users=db.users.filter(user=>user.role!=="student" || user.classId!==activeClass.id); db.classes=db.classes.filter(item=>item.id!==activeClass.id);
          state.activeClassId=db.classes[0].id; state.expandedStudent=null; state.teacherTopicDetail=null; state.studentFormOpen=false; state.classRenameFormOpen=false; state.studentProfileNotice=""; await save(); renderTeacher();
        } catch (deleteError) { alert("Klassen kunne ikke slettes fra den centrale database."); console.error(deleteError); }
      }
    }
    if (action==="reset-topic-progress") {
      const topic=actionButton.dataset.resetTopic, student=db.users.find(user=>user.id===actionButton.dataset.resetStudent && user.role==="student");
      if (!student || !TOPICS[topic]) return;
      const count=practiceResults(student).filter(item=>item.topic===topic).length;
      const keepsHeatmaps=MATRIX_DRILL_TOPICS.has(topic);
      const resetMessage=keepsHeatmaps
        ? `Vil du nulstille fremskridtet i ${TOPICS[topic].name} for ${student.name}? ${count} besvarelser fjernes fra den aktuelle fremskridtsmåling, men alle tidligere heatmaps bevares.`
        : `Vil du nulstille fremskridtet i ${TOPICS[topic].name} for ${student.name}? ${count} besvarelser slettes permanent.`;
      if (confirm(resetMessage)) {
        try {
          const sessionTopic=DRILL_SESSION_TOPICS[topic];
          if (keepsHeatmaps) {
            student.progressResetAt={...(student.progressResetAt || {}),[topic]:new Date().toISOString()};
          } else {
            if (usingCentralDatabase) { await backend.deleteResults(student.id, topic); if (sessionTopic) await backend.deleteResults(student.id, sessionTopic); }
            student.results=(student.results || []).filter(item=>item.topic!==topic && (!sessionTopic || item.topic!==sessionTopic));
          }
          state.teacherTopicDetail=null; await save(); renderTeacher();
        } catch (resetError) { alert("Fremskridtet kunne ikke nulstilles."); console.error(resetError); }
      }
    }
    if (action==="toggle-student-form") { state.studentFormOpen=!state.studentFormOpen; state.classRenameFormOpen=false; renderTeacher(); if (state.studentFormOpen) document.getElementById("student-name")?.focus(); }
    if (action==="remove-student") {
      const student=db.users.find(user=>user.id===state.expandedStudent && user.role==="student" && inActiveClass(user));
      if (student && confirm(`Vil du fjerne ${student.name} fra klassen? Elevens resultater bliver også slettet.`)) {
        try {
          if (usingCentralDatabase) await backend.manageStudent("delete", { studentId:student.id });
          db.users=db.users.filter(user=>user.id!==student.id); state.expandedStudent=null; state.teacherTopicDetail=null; await save(); renderTeacher();
        } catch (removeError) { alert("Eleven kunne ikke fjernes."); console.error(removeError); }
      }
    }
    if (action==="reset-demo") { if (confirm("Vil du nulstille alle demoresultater?")) { db=normalizeDatabase(defaultDatabase()); state.user=db.users.find(u=>u.role==="teacher"); state.studentFormOpen=false; save(); renderTeacher(); } }
  });
  document.addEventListener("pointerdown", event => {
    const borrowSource=event.target.closest?.("[data-borrow-ten]");
    if (borrowSource) { beginBorrowingSubtractionDrag(event,borrowSource); return; }
    const source=event.target.closest?.("[data-pull-digit]");
    if (source) { beginDivisionLollipopDrag(event,source); return; }
    const additionSource=event.target.closest?.("[data-addition-token]");
    if (additionSource) { beginColumnAdditionDrag(event,additionSource); return; }
    const multiplicationSource=event.target.closest?.("[data-multiply-source]");
    if (multiplicationSource) beginColumnMultiplicationDrag(event,multiplicationSource);
  });
  document.addEventListener("pointermove", event => { moveBorrowingSubtractionDrag(event); moveDivisionLollipopDrag(event); moveColumnAdditionDrag(event); moveColumnMultiplicationDrag(event); }, {passive:false});
  document.addEventListener("pointerup", event => { finishBorrowingSubtractionDrag(event); finishDivisionLollipopDrag(event); finishColumnAdditionDrag(event); finishColumnMultiplicationDrag(event); });
  document.addEventListener("pointercancel", event => { finishBorrowingSubtractionDrag(event,true); finishDivisionLollipopDrag(event,true); finishColumnMultiplicationDrag(event,true); finishColumnAdditionDrag(event,true); });
  document.addEventListener("change", event => {
    if (isStudentView()) return; // This listener edits teacher assignments only.
    const letterStudentId = event.target.dataset?.letterStudent;
    if (letterStudentId) {
      const student = db.users.find(user => user.id === letterStudentId && user.role === "student");
      if (!student) return;
      const letter = event.target.value, next = new Set(student.assignedLetters);
      event.target.checked ? next.add(letter) : next.delete(letter);
      if (!next.size) { event.target.checked=true; return; }
      student.assignedLetters=LETTER_KEYS.filter(item=>next.has(item)); save();
      const count=document.querySelector(".letter-selection-count"); if (count) count.textContent=student.assignedLetters.length;
      return;
    }
    const numberStudentId = event.target.dataset?.numberStudent;
    if (numberStudentId) {
      const student = db.users.find(user => user.id === numberStudentId && user.role === "student");
      if (!student) return;
      const number = Number(event.target.value), next = new Set(student.assignedNumbers);
      event.target.checked ? next.add(number) : next.delete(number);
      if (!next.size) { event.target.checked=true; return; }
      student.assignedNumbers=[...next].sort((a,b)=>a-b); save();
      const count=document.querySelector(".number-selection-count"); if (count) count.textContent=student.assignedNumbers.length;
      return;
    }
    const addendStudentId = event.target.dataset?.addendStudent;
    if (addendStudentId) {
      const student = db.users.find(user => user.id === addendStudentId && user.role === "student");
      if (!student) return;
      const position = event.target.dataset.addendPosition === "second" ? "second" : "first";
      const key = position === "second" ? "assignedAddendSeconds" : "assignedAddends";
      const addend = Number(event.target.value), next = new Set(student[key]);
      event.target.checked ? next.add(addend) : next.delete(addend);
      if (!next.size) { event.target.checked=true; return; }
      student[key]=[...next].sort((a,b)=>a-b); save();
      const count=document.querySelector(`.addition-selection-count[data-addend-position="${position}"]`); if (count) count.textContent=student[key].length;
      return;
    }
    const tableStudentId = event.target.dataset?.tableStudent;
    if (tableStudentId) {
      const student = db.users.find(user => user.id === tableStudentId && user.role === "student");
      if (!student) return;
      const table = Number(event.target.value), next = new Set(student.assignedTables);
      event.target.checked ? next.add(table) : next.delete(table);
      if (!next.size) { event.target.checked=true; return; }
      student.assignedTables=[...next].sort((a,b)=>a-b); save();
      const count=document.querySelector(".table-selection-count"); if (count) count.textContent=student.assignedTables.length;
      return;
    }
    const studentId = event.target.dataset?.studentClass;
    if (!studentId) return;
    const student = db.users.find(user => user.id === studentId && user.role === "student");
    const targetClass = db.classes.find(item => item.id === event.target.value);
    if (!student || !targetClass) return;
    student.classId=targetClass.id; state.activeClassId=targetClass.id; state.expandedStudent=student.id; state.teacherTopicDetail=null; save(); renderTeacher();
  });
  document.addEventListener("keydown", event => {
    if (event.target.closest?.("[data-obbe-shout], [data-obbe-mute]") && (event.key === "Enter" || event.key === " ")) return;
    const luigi=event.target.closest?.("[data-luigi-audio]");
    if (luigi && (event.key==="Enter"||event.key===" ")) { event.preventDefault(); luigi.click(); return; }
    const kaptajn=event.target.closest?.("[data-kaptajn-audio]");
    if (kaptajn && (event.key==="Enter"||event.key===" ")) { event.preventDefault(); kaptajn.click(); return; }
    const erling=event.target.closest?.("[data-erling-audio]");
    if (erling && (event.key==="Enter"||event.key===" ")) { event.preventDefault(); erling.click(); return; }
    const student=event.target.closest?.("[data-student]");
    if (student && (event.key==="Enter"||event.key===" ")) { event.preventDefault(); student.click(); return; }
    // `event.key` for space is normally a literal space, but some keyboard/browser
    // combinations report "Spacebar" instead. `event.code` makes the next-task
    // shortcut work consistently regardless of the currently focused element.
    const isContinueKey=event.key === "Enter" || event.key === " " || event.key === "Spacebar" || event.code === "Space";
    if (state.view === "exercise" && state.answered && isContinueKey) {
      const continueButton = document.querySelector('[data-action="continue-after-correction"]');
      if (continueButton && !continueButton.hidden) {
        event.preventDefault();
        continueButton.click();
        return;
      }
    }
    if (state.view !== "exercise" || state.answered) return;
    if (state.task?.topic === "subtractionBorrowing") {
      if (event.target.closest?.("[data-borrow-ten]")) return;
      if (/^\d$/.test(event.key)) { event.preventDefault(); handleBorrowingSubtractionKey(event.key); }
      return;
    }
    if (state.task?.topic === "divisionLollipops") {
      if (event.target.closest?.("[data-pull-digit]")) return;
      if (/^\d$/.test(event.key)) { event.preventDefault(); handleDivisionLollipopKey(event.key); }
      else if (event.key === "Backspace") { event.preventDefault(); handleDivisionLollipopKey("delete"); }
      else if (event.key === "Enter" && state.task.stage === "quotient") { event.preventDefault(); document.getElementById("division-lollipop-form")?.requestSubmit(); }
      return;
    }
    if (state.task?.topic === "multiplicationColumn") return;
    if (state.task?.topic === "additionColumn") {
      if (event.target.closest?.("[data-addition-token]")) return;
      if (/^\d$/.test(event.key)) { event.preventDefault(); handleColumnAdditionKey(event.key); }
      else if (event.key === "Backspace") { event.preventDefault(); handleColumnAdditionKey("delete"); }
      else if (event.key === "Enter" && state.task.phase === "answer") { event.preventDefault(); submitColumnAdditionAnswer(); }
      return;
    }
    if (/^\d$/.test(event.key)) handleKeypad(event.key);
    if (event.key === "-") handleKeypad("minus");
    if (event.key === "Backspace") handleKeypad("delete");
    if (event.key === "Enter") handleKeypad("enter");
  });
  window.addEventListener("storage", event => {
    if (isLocalStudent() && backend.isOwnLocalProgressKey(event.key) && event.newValue === null) {
      state.matrixDrill=null; state.task=null;
      window.location.reload();
    }
  });
  window.addEventListener("pagehide", () => {
    negativeNumberLine?.pauseAudio();
    endTrackedExercise();
    leaveIncoming();
    leaveClock();
    leaveSkak(); leaveAngles(); leaveRunner(); disposeMarley?.(); disposeMarley=null;
    leaveMarleyAddition();
    leavePlusPenalhus();
    leaveTenFriends();
    leaveFractionLesson();
    stopErlingAudio();
    stopKaptajnAudio();
    stopLuigiAudio();
    clearDivisionLollipopDrag();
    clearBorrowingSubtractionDrag();
    clearColumnAdditionDrag(); clearColumnMultiplicationDrag();
    if (state.matrixDrill && !state.matrixDrill.finalizedAt) finalizeMatrixDrillSession("abandoned");
  });
  document.addEventListener("jm-exit-student-view", () => {
    if (!isStudentView()) return;
    const button = document.createElement("button");
    button.dataset.action = "exit-student-view";
    button.hidden = true;
    app.appendChild(button); button.click(); button.remove();
  });
  async function start() {
    if (!usingCentralDatabase) { render(); return; }
    try {
      const loaded = await backend.loadDatabase();
      db = normalizeDatabase(loaded.database, false);
      state.user = db.users.find(user => user.id === loaded.currentUserId);
      if (!state.user) throw new Error("Brugerprofilen mangler.");
      window.JacobStudentView?.bind(state.user);
      if (isStudentView()) jacobFrontend = true;
      state.view = homeView();
      if (state.user.role === "teacher") teacherResultsCursor = loaded.resultsCursor || null;
      render();
      // Sync the normalized school state in the background; the UI does not need to wait for it.
      if (state.user.role === "teacher") save();
    } catch {
      state.user=null; state.view="login"; renderLogin();
    }
  }
  start();
})();



