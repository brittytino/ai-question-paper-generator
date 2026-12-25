import { FORMATS } from "./formats.ts";
import { paperFromFormat } from "./paper.ts";
import type { BankQuestion, BaseQuestion, Paper, Question } from "./types.ts";

const q = (id: string, text: string, answer: string, rest: Partial<Question> = {}): Question => ({ id, text, answer, type: "short", options: [], bloom: "", co: "", difficulty: "medium", alt: null, ...rest });
const mcq = (id: string, text: string, options: string[], right: number, rest: Partial<Question> = {}) => q(id, text, options[right], { type: "mcq", options, difficulty: "easy", ...rest });
const half = (x: Question): BaseQuestion => { const { alt: _alt, ...r } = x; return r; };

function sample(id: string, formatId: string, details: Partial<Paper>, questions: Question[][]): Paper {
  const p = paperFromFormat(FORMATS.find((f) => f.id === formatId)!, details);
  p.id = id;
  p.sections.forEach((s, i) => { s.id = `${id}-${i + 1}`; s.questions = questions[i]; });
  return p;
}

export function samplePapers(): Paper[] {
  return [
    sample("sample-dbms", "ca-test", {
      title: "Continuous Assessment Test 1", institution: "Your College Name", department: "Department of Computer Science", subject: "Database Management Systems", subjectCode: "CS301", classLabel: "II Year B.Sc. Computer Science",
      syllabus: "Unit 1: Database concepts, three-level architecture, ER model\nUnit 2: Relational model, keys, SQL, normalisation up to BCNF",
      outcomes: ["CO1: Explain database concepts and draw ER models", "CO2: Write SQL queries and normalise relations"],
    }, [
      [
        q("d1", "Define data independence. Name its two types.", "The ability to change the schema at one level without changing the schema at the next higher level (1 mark). Types: logical and physical data independence (1 mark).", { bloom: "K1", co: "CO1", difficulty: "easy" }),
        q("d2", "Differentiate a primary key from a candidate key.", "A candidate key is any minimal set of attributes that identifies a tuple uniquely; a relation may have several (1 mark). The primary key is the one candidate key chosen by the designer, and it cannot be NULL (1 mark).", { bloom: "K2", co: "CO1", difficulty: "easy" }),
        q("d3", "What is a weak entity set? Give one example.", "An entity set without enough attributes to form a key of its own; it depends on an owner entity (1 mark). Example: Dependent of an Employee (1 mark).", { bloom: "K1", co: "CO1", difficulty: "easy" }),
        q("d4", "Write an SQL query to list the names of students who scored more than 75, from Student(roll, name, marks).", "```sql\nSELECT name FROM Student WHERE marks > 75;\n```", { bloom: "K2", co: "CO2", type: "program" }),
        q("d5", "State the condition for a relation to be in second normal form.", "It is in 1NF (1 mark) and no non-prime attribute is partially dependent on any candidate key (1 mark).", { bloom: "K1", co: "CO2" }),
      ],
      [
        q("d6", "Explain the three-level architecture of a database system with a neat diagram. How does it support data independence?", "Diagram (3). Internal, conceptual and external levels explained (6). Mappings between levels, and logical and physical data independence (4).", { type: "long", bloom: "K2", co: "CO1",
          alt: half(q("d6b", "Draw an ER diagram for a college library that has members, books, copies of books and loans. Show keys, cardinalities and participation, and list your assumptions.", "Entities and attributes (4). Keys, with Copy as a weak entity of Book (2). Relationships and cardinalities: Book 1:N Copy, Member 1:N Loan, Copy 1:N Loan (4). Participation (2). Assumptions (1).", { type: "problem", bloom: "K3", co: "CO1" })) }),
        q("d7", "Consider Employee(eid, ename, salary, did) and Department(did, dname, city). Write SQL for:\n(i) names of employees who work in Chennai\n(ii) average salary of each department\n(iii) departments with more than 5 employees\n(iv) the highest paid employee in each department", "(i) Join with city = 'Chennai' (3). (ii) AVG(salary) with GROUP BY did (3). (iii) GROUP BY did HAVING COUNT(*) > 5 (3). (iv) Correlated subquery comparing salary with MAX(salary) in the same did (4).", { type: "problem", bloom: "K3", co: "CO2",
          alt: half(q("d7b", "Explain the different types of joins in SQL. Illustrate each one with sample tables and its result.", "Inner, left outer, right outer, full outer and cross join: about 2 marks each for the definition and result (10). Sample tables (3).", { type: "long", bloom: "K2", co: "CO2" })) }),
      ],
      [
        q("d8", "R(A, B, C, D, E) has the functional dependencies $A \\rightarrow BC$, $CD \\rightarrow E$, $B \\rightarrow D$ and $E \\rightarrow A$.\n(i) Find all candidate keys.\n(ii) State the highest normal form of R, with reasons.\n(iii) Decompose R into BCNF if it is not already in BCNF.", "(i) Closures: $A^+ = ABCDE$, $E^+ = ABCDE$, $(CD)^+ = ABCDE$, $(BC)^+ = ABCDE$. The candidate keys are A, E, CD and BC (6).\n(ii) All attributes are prime, so R is in 3NF. $B \\rightarrow D$ breaks BCNF because B is not a superkey (4).\n(iii) Decompose on $B \\rightarrow D$ into R1(B, D) and R2(A, B, C, E). Both are in BCNF; $CD \\rightarrow E$ is not preserved (4).", { type: "problem", bloom: "K4", co: "CO2", difficulty: "hard",
          alt: half(q("d8b", "A shop stores every sale in one table: Sale(billNo, date, custId, custName, itemId, itemName, price, qty), where price is the item's current price.\n(i) Explain the insertion, deletion and update anomalies with examples from this table.\n(ii) List the functional dependencies.\n(iii) Normalise the table to 3NF, showing each step.", "(i) One example of each anomaly (4).\n(ii) billNo gives date and custId; custId gives custName; itemId gives itemName and price; (billNo, itemId) gives qty (4).\n(iii) 2NF removes the partial dependencies, 3NF removes custId to custName: Bill(billNo, date, custId), Customer(custId, custName), Item(itemId, itemName, price), BillItem(billNo, itemId, qty) (6).", { type: "case", bloom: "K4", co: "CO2", difficulty: "hard" })) }),
      ],
    ]),
    sample("sample-science", "unit-test", {
      title: "Unit Test 1", institution: "Your School Name", subject: "Science", classLabel: "Class 10", syllabus: "Chemical reactions and equations\nAcids, bases and salts",
    }, [
      [
        mcq("s1", "Which gas is given off when zinc reacts with dilute sulphuric acid?", ["Oxygen", "Hydrogen", "Carbon dioxide", "Sulphur dioxide"], 1),
        mcq("s2", "The pH of a neutral solution at 25 °C is", ["0", "1", "7", "14"], 2),
        mcq("s3", "Rusting of iron is an example of", ["Reduction of iron", "Neutralisation", "Decomposition", "Oxidation of iron"], 3),
        mcq("s4", "The chemical name of baking soda is", ["Sodium hydrogencarbonate", "Sodium carbonate", "Sodium hydroxide", "Calcium carbonate"], 0),
        mcq("s5", "Which of these turns red litmus blue?", ["Vinegar", "Lemon juice", "Soap solution", "Distilled water"], 2),
      ],
      [
        q("s6", "Balance this equation: $Fe + H_2O \\rightarrow Fe_3O_4 + H_2$", "$3Fe + 4H_2O \\rightarrow Fe_3O_4 + 4H_2$", { type: "problem" }),
        q("s7", "Why should curd not be kept in brass or copper vessels?", "Curd contains lactic acid (1 mark), which reacts with the metal and forms harmful compounds (1 mark)."),
        q("s8", "What is a decomposition reaction? Give one example with its equation.", "A single reactant breaks down into two or more simpler products (1 mark). Example: $CaCO_3 \\rightarrow CaO + CO_2$ on heating (1 mark).", { difficulty: "easy" }),
      ],
      [
        q("s9", "Solution A has pH 2 and solution B has pH 5.\n(i) Which one is more acidic?\n(ii) How many times greater is its hydrogen ion concentration?\n(iii) What happens to the pH of A if water is added?", "(i) A.\n(ii) $10^{5-2} = 1000$ times.\n(iii) The pH rises towards 7.", { type: "problem" }),
        q("s10", "Give one difference between displacement and double displacement reactions, and write one balanced equation for each.", "In displacement one element takes the place of another in a compound; in double displacement two compounds exchange ions (1). $Zn + CuSO_4 \\rightarrow ZnSO_4 + Cu$ (1). $Na_2SO_4 + BaCl_2 \\rightarrow BaSO_4 + 2NaCl$ (1)."),
        q("s11", "How is plaster of Paris made? Write the equation, and state one use.", "By heating gypsum at about 373 K (1). $CaSO_4 \\cdot 2H_2O \\rightarrow CaSO_4 \\cdot \\frac{1}{2}H_2O + 1\\frac{1}{2}H_2O$ (1). Use: supporting fractured bones (1)."),
      ],
      [
        q("s12", "What is a redox reaction? In $CuO + H_2 \\rightarrow Cu + H_2O$, name the substance oxidised, the substance reduced, the oxidising agent and the reducing agent.", "Oxidation and reduction happen together (1). Oxidised: $H_2$ (1). Reduced: $CuO$ (1). Oxidising agent: $CuO$ (1). Reducing agent: $H_2$ (1).", { type: "long",
          alt: half(q("s12b", "Describe an activity to show that acids conduct electricity in water. Draw the set-up and explain why glucose solution does not conduct.", "Set-up diagram with beaker, two nails, bulb and battery (2). The bulb glows with dilute HCl because of ions (2). Glucose does not form ions in water (1).", { type: "long" })) }),
      ],
    ]),
    sample("sample-maths", "tutorial", {
      title: "Tutorial 3: Differentiation and integration", institution: "Your College Name", department: "Department of Mathematics", subject: "Engineering Mathematics I", subjectCode: "MA101", classLabel: "I Year B.E.", syllabus: "Limits, derivatives, maxima and minima, integration by parts, area under curves",
      outcomes: ["CO1: Apply derivatives to find maxima and minima", "CO2: Evaluate integrals and use them to find areas"],
    }, [
      [
        q("m1", "Evaluate $\\lim_{x \\to 2} \\frac{x^2 - 4}{x - 2}$.", "$\\lim_{x \\to 2} (x + 2) = 4$", { type: "problem", bloom: "K2", co: "CO1", difficulty: "easy" }),
        q("m2", "Differentiate $x^3 - 4x^2 + 7x - 2$ with respect to $x$.", "$3x^2 - 8x + 7$", { type: "problem", bloom: "K2", co: "CO1", difficulty: "easy" }),
        q("m3", "State the formula for integration by parts.", "$\\int u \\, dv = uv - \\int v \\, du$", { bloom: "K1", co: "CO2", difficulty: "easy" }),
        q("m4", "Evaluate $\\int_0^2 x^2 \\, dx$.", "$\\left[\\frac{x^3}{3}\\right]_0^2 = \\frac{8}{3}$", { type: "problem", bloom: "K2", co: "CO2", difficulty: "easy" }),
      ],
      [
        q("m5", "Find the points on $y = x^3 - 3x + 1$ where the tangent is parallel to the x-axis.", "$y' = 3x^2 - 3 = 0$ gives $x = \\pm 1$. The points are $(1, -1)$ and $(-1, 3)$.", { type: "problem", bloom: "K3", co: "CO1" }),
        q("m6", "Evaluate $\\int x^2 \\cos x \\, dx$.", "By parts twice: $x^2 \\sin x + 2x \\cos x - 2 \\sin x + C$", { type: "problem", bloom: "K3", co: "CO2" }),
        q("m7", "If $f(x) = \\sin 2x \\cos 3x$, find $f'(x)$.", "$2 \\cos 2x \\cos 3x - 3 \\sin 2x \\sin 3x$", { type: "problem", bloom: "K3", co: "CO1" }),
        q("m8", "Find the area enclosed between $y = x$ and $y = x^2$.", "The curves meet at $x = 0$ and $x = 1$. Area $A = \\int_0^1 (x - x^2) \\, dx = \\frac{1}{2} - \\frac{1}{3} = \\frac{1}{6}$ square units.", { type: "problem", bloom: "K3", co: "CO2" }),
      ],
      [
        q("m9", "An open box is made from a 12 cm square sheet by cutting equal squares from the corners and folding up the sides. Find the size of the cut that gives the greatest volume, and prove that it is a maximum.", "$V = x(12 - 2x)^2$ and $V' = 12(x - 2)(x - 6)$. Only $x = 2$ is possible, since $x = 6$ leaves no base. $V'' = 24x - 96$, which is $-48$ at $x = 2$, so it is a maximum. Cut 2 cm squares; $V = 128$ cm³.", { type: "problem", bloom: "K4", co: "CO1", difficulty: "hard" }),
        q("m10", "A student writes $\\int_{-1}^{1} \\frac{1}{x^2} \\, dx = \\left[-\\frac{1}{x}\\right]_{-1}^{1} = -2$. The function is positive everywhere, so how can the area be negative? Find the mistake and give the correct conclusion.", "$\\frac{1}{x^2}$ is not defined at $x = 0$, which lies inside the interval, so the fundamental theorem cannot be used across it. Split at 0: each part grows without limit, so the integral diverges.", { type: "case", bloom: "K5", co: "CO2", difficulty: "hard" }),
      ],
    ]),
  ];
}

const b = (topic: string, marks: number, difficulty: BankQuestion["difficulty"], text: string, answer: string): BankQuestion => ({ id: "", text, answer, marks, topic, difficulty, subject: "Mathematics", type: marks > 1 ? "problem" : "short", options: [], bloom: "", co: "", createdAt: "" });

/** The maths questions that came with the first version of this project, with answers added. */
export const STARTER_BANK: BankQuestion[] = [
  b("Algebra", 2, "easy", "Solve for $x$: $3x + 7 = 22$", "$3x = 15$, so $x = 5$"),
  b("Algebra", 3, "easy", "Find the value of $x$ in the equation $5x - 3 = 2x + 9$", "$3x = 12$, so $x = 4$"),
  b("Algebra", 5, "medium", "Solve the system of equations $2x + y = 5$ and $3x - 2y = 4$", "Substitute $y = 5 - 2x$: $7x = 14$, so $x = 2$ and $y = 1$"),
  b("Algebra", 3, "medium", "Solve the quadratic equation $x^2 + 5x + 6 = 0$", "$(x + 2)(x + 3) = 0$, so $x = -2$ or $x = -3$"),
  b("Algebra", 4, "medium", "Find the roots of the equation $2x^2 - 7x + 3 = 0$", "$(2x - 1)(x - 3) = 0$, so $x = \\frac{1}{2}$ or $x = 3$"),
  b("Algebra", 4, "hard", "For what values of $k$ will the equation $x^2 + kx + 4 = 0$ have equal roots?", "$k^2 - 16 = 0$, so $k = \\pm 4$"),
  b("Algebra", 4, "medium", "Find all the zeros of the polynomial $p(x) = x^3 - 3x^2 + 3x - 1$", "$p(x) = (x - 1)^3$, so the only zero is $x = 1$, repeated three times"),
  b("Algebra", 3, "medium", "If one zero of $f(x) = x^2 - 3x + k$ is 2, find the value of $k$ and the other zero.", "$4 - 6 + k = 0$, so $k = 2$. The sum of the zeros is 3, so the other zero is 1"),
  b("Algebra", 4, "medium", "If $A = \\begin{pmatrix} 2 & 3 \\\\ 1 & 4 \\end{pmatrix}$, find $A^2$", "$A^2 = \\begin{pmatrix} 7 & 18 \\\\ 6 & 19 \\end{pmatrix}$"),
  b("Calculus", 2, "easy", "Find $\\lim_{x \\to 0} \\frac{\\sin x}{x}$", "$1$"),
  b("Calculus", 4, "medium", "Solve the differential equation $\\frac{dy}{dx} = e^{2x}$", "$y = \\frac{1}{2} e^{2x} + C$"),
  b("Calculus", 5, "hard", "Find the general solution of $\\frac{d^2y}{dx^2} + 4\\frac{dy}{dx} + 4y = 0$", "$(m + 2)^2 = 0$, so $y = (C_1 + C_2 x) e^{-2x}$"),
  b("Geometry", 2, "easy", "Find the distance between the points $(3, 4)$ and $(-1, 7)$", "$\\sqrt{(-4)^2 + 3^2} = 5$"),
  b("Geometry", 4, "medium", "Find the equation of the line through $(2, 3)$ perpendicular to $2x + y = 5$", "The slope is $\\frac{1}{2}$, so $x - 2y + 4 = 0$"),
  b("Geometry", 3, "medium", "Find the equation of the circle with centre $(2, -3)$ that passes through the origin", "$r^2 = 4 + 9 = 13$, so $(x - 2)^2 + (y + 3)^2 = 13$"),
  b("Geometry", 4, "medium", "Find the centre and radius of the circle $x^2 + y^2 - 6x + 4y + 9 = 0$", "$(x - 3)^2 + (y + 2)^2 = 4$, so the centre is $(3, -2)$ and the radius is 2"),
  b("Geometry", 4, "medium", "In triangle ABC, $a = 5$, $b = 6$ and $c = 7$. Find angle A.", "$\\cos A = \\frac{36 + 49 - 25}{84} = \\frac{5}{7}$, so $A \\approx 44.4°$"),
  b("Geometry", 2, "easy", "Find the sum of the interior angles of a regular pentagon.", "$(5 - 2) \\times 180° = 540°$"),
  b("Geometry", 4, "medium", "Find the area of a regular hexagon with side 4 cm.", "$\\frac{3\\sqrt{3}}{2} \\times 16 = 24\\sqrt{3} \\approx 41.6$ cm²"),
  b("Trigonometry", 3, "easy", "If $\\sin\\theta = \\frac{3}{5}$ and $\\theta$ is acute, find $\\cos\\theta$ and $\\tan\\theta$.", "$\\cos\\theta = \\frac{4}{5}$ and $\\tan\\theta = \\frac{3}{4}$"),
  b("Trigonometry", 2, "easy", "Find the value of $\\sin 60° + \\cos 30° - \\tan 45°$.", "$\\sqrt{3} - 1$"),
  b("Trigonometry", 4, "medium", "Prove that $\\sin^4\\theta - \\cos^4\\theta = \\sin^2\\theta - \\cos^2\\theta$", "Factorise as $(\\sin^2\\theta + \\cos^2\\theta)(\\sin^2\\theta - \\cos^2\\theta)$ and use $\\sin^2\\theta + \\cos^2\\theta = 1$"),
  b("Trigonometry", 4, "medium", "From a point on the ground, the angle of elevation of the top of a 100 m tower is 30°. Find the distance of the point from the foot of the tower.", "$\\frac{100}{\\tan 30°} = 100\\sqrt{3} \\approx 173.2$ m"),
  b("Trigonometry", 4, "medium", "A person on top of a cliff 120 m high sees a boat at an angle of depression of 35°. Find the distance of the boat from the base of the cliff.", "$\\frac{120}{\\tan 35°} \\approx 171.4$ m"),
  b("Probability", 3, "medium", "A bag contains 5 red and 7 blue marbles. Two are drawn at random without replacement. Find the probability that both are red.", "$\\frac{5}{12} \\times \\frac{4}{11} = \\frac{5}{33}$"),
  b("Probability", 5, "hard", "Three fair dice are rolled. Find the probability of getting a sum of 10.", "27 of the 216 outcomes give 10, so $\\frac{27}{216} = \\frac{1}{8}$"),
  b("Probability", 3, "medium", "The mean of 20 observations is 42. If one observation is 50, find the mean of the rest.", "$\\frac{840 - 50}{19} = \\frac{790}{19} \\approx 41.58$"),
  b("Probability", 5, "medium", "The marks of 10 students are 65, 72, 84, 56, 91, 75, 68, 77, 83, 79. Find the mean, median and mode.", "Mean $= 75$. Median $= \\frac{75 + 77}{2} = 76$. There is no mode, because no mark is repeated"),
];
