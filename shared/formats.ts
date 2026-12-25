import type { Format, SectionPattern } from "./types.ts";

const s = (
  name: string, count: number, marks: number,
  rest: Partial<SectionPattern> = {},
): SectionPattern => ({ name, count, attempt: count, marks, instruction: "", choice: false, types: [], bloom: [], ...rest });

/**
 * Starting points, not official board patterns. Every number can be changed in the app,
 * and a changed pattern can be saved as your own format.
 */
export const FORMATS: Format[] = [
  { id: "tutorial", name: "Tutorial sheet", level: "college", description: "Practice problems for one unit, easy to hard.", duration: "1 hour", instructions: [], showCO: true, showBloom: true, builtin: true,
    sections: [s("Warm up", 4, 2, { types: ["short", "problem"], bloom: ["K1", "K2"] }), s("Practice", 4, 5, { types: ["problem"], bloom: ["K3"] }), s("Challenge", 2, 6, { types: ["problem", "case"], bloom: ["K4", "K5"] })] },
  { id: "ca-test", name: "CA / internal test", level: "college", description: "Two-mark questions, then either/or long answers.", duration: "1 hour 30 minutes", instructions: ["Answer all questions."], showCO: true, showBloom: true, builtin: true,
    sections: [s("Part A", 5, 2, { types: ["short"], bloom: ["K1", "K2"] }), s("Part B", 2, 13, { choice: true, types: ["long", "problem"], bloom: ["K2", "K3"] }), s("Part C", 1, 14, { choice: true, types: ["case", "problem"], bloom: ["K3", "K4"] })] },
  { id: "semester", name: "Semester end exam", level: "college", description: "Full syllabus, 100 marks, one either/or question per unit.", duration: "3 hours", instructions: ["Answer all questions."], showCO: true, showBloom: true, builtin: true,
    sections: [s("Part A", 10, 2, { types: ["short"], bloom: ["K1", "K2"] }), s("Part B", 5, 13, { choice: true, types: ["long", "problem"], bloom: ["K2", "K3"] }), s("Part C", 1, 15, { choice: true, types: ["case", "problem"], bloom: ["K4", "K5"] })] },
  { id: "quiz", name: "Quiz (MCQ)", level: "college", description: "Quick objective test.", duration: "20 minutes", instructions: ["Choose the best answer.", "There is no negative marking."], showCO: true, showBloom: false, builtin: true,
    sections: [s("Questions", 20, 1, { types: ["mcq"], bloom: ["K1", "K2", "K3"] })] },
  { id: "assignment", name: "Assignment", level: "college", description: "Open-ended take-home work.", duration: "", instructions: ["Write in your own words and cite your sources."], showCO: true, showBloom: true, builtin: true,
    sections: [s("Questions", 5, 10, { types: ["long", "problem", "case"], bloom: ["K3", "K4", "K5", "K6"] })] },
  { id: "lab", name: "Lab exam and viva", level: "college", description: "One program or experiment, then viva questions.", duration: "3 hours", instructions: ["Complete one exercise and be ready for the viva."], showCO: true, showBloom: false, builtin: true,
    sections: [s("Exercise", 2, 40, { attempt: 1, types: ["program", "problem"], bloom: ["K3", "K6"], instruction: "Answer any one." }), s("Viva questions", 10, 1, { types: ["short"], bloom: ["K1", "K2"] })] },
  { id: "worksheet", name: "Class worksheet", level: "school", description: "Mixed practice for one chapter.", duration: "40 minutes", instructions: [], showCO: false, showBloom: false, builtin: true,
    sections: [s("Fill in the blanks", 5, 1, { types: ["fill"] }), s("True or false", 5, 1, { types: ["truefalse"] }), s("Answer in short", 5, 2, { types: ["short"] })] },
  { id: "unit-test", name: "Unit test", level: "school", description: "One or two chapters, 25 marks.", duration: "45 minutes", instructions: ["All questions are compulsory."], showCO: false, showBloom: false, builtin: true,
    sections: [s("Section A", 5, 1, { types: ["mcq"] }), s("Section B", 3, 2, { types: ["short"] }), s("Section C", 3, 3, { types: ["short", "problem"] }), s("Section D", 1, 5, { choice: true, types: ["long"] })] },
  { id: "term-exam", name: "Half-yearly / annual exam", level: "school", description: "Full paper, 80 marks, objective to case based.", duration: "3 hours", instructions: ["All questions are compulsory.", "Some questions have an internal choice.", "Draw neat diagrams wherever needed."], showCO: false, showBloom: false, builtin: true,
    sections: [s("Section A", 20, 1, { types: ["mcq", "assertion"] }), s("Section B", 6, 2, { types: ["short"] }), s("Section C", 7, 3, { types: ["short", "problem"] }), s("Section D", 3, 5, { choice: true, types: ["long"] }), s("Section E", 3, 4, { types: ["case"] })] },
  { id: "primary", name: "Primary class test", level: "school", description: "Short and friendly, for younger students.", duration: "40 minutes", instructions: ["Read each question slowly."], showCO: false, showBloom: false, builtin: true,
    sections: [s("Choose the right answer", 5, 1, { types: ["mcq"] }), s("Fill in the blanks", 5, 1, { types: ["fill"] }), s("Match the following", 1, 5, { types: ["match"] }), s("Answer in one line", 5, 1, { types: ["short"] })] },
];
