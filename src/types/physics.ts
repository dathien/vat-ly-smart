export type UserRole = 'teacher' | 'student' | 'parent';

export interface UserAccount {
  id: string;
  name: string;
  role: UserRole;
  email: string;
  classId?: string;
  linkedStudentId?: string; // For parent role: strictly limits access to linked child
  title?: string;
}

export type GradeLevel = 10 | 11 | 12;

export type KnowledgeType =
  | 'chinh-khoa'
  | 'chuyen-de'
  | 'on-tap'
  | 'mo-rong';

export type LabCategory =
  | 'co-hoc'
  | 'dao-dong-song'
  | 'dien-hoc'
  | 'nhiet-hoc'
  | 'tu-truong'
  | 'hat-nhan'
  | 'quang-hoc';

export type EngineType =
  | 'measurement'
  | 'kinematics_1d'
  | 'projectile_2d'
  | 'forces_newton'
  | 'spring_pulley'
  | 'torque_lever'
  | 'energy_collision'
  | 'circular_motion'
  | 'oscillation'
  | 'waves_ripple'
  | 'standing_sound'
  | 'em_young'
  | 'electrostatics'
  | 'dc_circuit'
  | 'thermo_kinetic'
  | 'gas_laws'
  | 'magnetism_lorentz'
  | 'induction_ac'
  | 'nuclear_decay'
  | 'optics_ray'
  | 'kepler_chaos_cyclotron';

export interface ExperimentParam {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  options?: { label: string; value: number }[];
}

export interface ExperimentDef {
  id: string;
  code: string;
  title: string;
  lab: LabCategory;
  grade: GradeLevel | 'Mở rộng';
  knowledgeType: KnowledgeType;
  engine: EngineType;
  variant: string;
  summary: string;
  problemStatement: string;
  predictionPrompt: string;
  predictionOptions: string[];
  correctPredictionIndex: number;
  apparatusList: string[];
  formulas: { expr: string; note: string }[];
  explanation: string;
  applications: string[];
  params: ExperimentParam[];
  primaryMetricLabel: string;
  primaryMetricUnit: string;
  secondaryMetricLabel: string;
  secondaryMetricUnit: string;
  graphXLabel: string;
  graphYLabel: string;
}

export interface Sim3DDef {
  id: string;
  index: number;
  title: string;
  category: LabCategory;
  grade: GradeLevel | 'Mở rộng';
  knowledgeType: KnowledgeType;
  description: string;
  formula: string;
  params: ExperimentParam[];
  cameraPresets: { label: string; pos: [number, number, number]; target: [number, number, number] }[];
}

export interface CurriculumLesson {
  id: string;
  lessonNumber?: string;
  title: string;
  knowledgeType: KnowledgeType;
  isPracticalLab?: boolean;
  objectives: string[];
  knowledgeSummary?: string[];
  formulaIds?: string[];
  practiceQuestionIds?: string[];
  quizQuestionIds?: string[];
  labGoal?: string;
  labDataColumns?: string[];
  experimentIds: string[];
  sim3dIds: string[];
}

export interface CurriculumChapter {
  id: string;
  semester: 1 | 2 | 'Chuyên đề';
  title: string;
  knowledgeType: KnowledgeType;
  lessons: CurriculumLesson[];
}

export interface GradeCurriculum {
  grade: GradeLevel;
  bookSeries: string;
  chapters: CurriculumChapter[];
}

export interface FormulaVariable {
  symbol: string;
  latexSymbol?: string;
  name: string;
  unit: string;
  defaultVal: number;
}

export interface SolverStepResult {
  value: number;
  secondaryValue?: number;
  formattedSummary: string;
  steps: {
    given: string;
    unitConversion: string;
    targetText: string;
    formulaLatex: string;
    transformedLatex: string;
    substitutionLatex: string;
    conclusionText: string;
    conditionNote: string;
  };
  error?: string;
  graphSeries?: {
    xLabel: string;
    yLabel: string;
    title: string;
    points: { x: number; y: number }[];
  };
}

export interface FormulaItem {
  id: string;
  grade: GradeLevel;
  chapter?: string;
  topic: string;
  title: string;
  expression: string;
  latexExpression?: string;
  relatedExperimentId?: string;
  variables: FormulaVariable[];
  condition: string;
  solveFor?: (targetSymbol: string, values: Record<string, number>) => { value: number; steps: string } | null;
}

export interface EncyclopediaEntry {
  id: string;
  term: string;
  category: LabCategory;
  grade: GradeLevel;
  summary: string;
  details: string;
  keyLaw: string;
  relatedExperimentId?: string;
}

export type QuestionFormat = 'trac-nghiem' | 'dung-sai' | 'tra-loi-ngan';
export type CognitiveLevel = 'nhan-biet' | 'thong-hieu' | 'van-dung' | 'van-dung-cao';

export interface QuestionGraphData {
  title: string;
  xLabel: string;
  yLabel: string;
  points: { x: number; y: number }[];
}

export interface QuestionTableData {
  headers: string[];
  rows: string[][];
}

export interface QuestionItem {
  id: string;
  grade: GradeLevel;
  semester?: 1 | 2 | 'Cả năm';
  chapter: string;
  topic?: string;
  lesson?: string;
  requirement?: string;
  source?: string;
  format: QuestionFormat;
  level: CognitiveLevel;
  prompt: string;
  options?: string[]; // 4 options for trac-nghiem, 4 statements for dung-sai
  correctIndex?: number; // for trac-nghiem
  trueFalseAnswers?: boolean[]; // 4 booleans for dung-sai
  trueFalseSolutions?: string[]; // individual explanations for a, b, c, d
  shortAnswer?: string; // for tra-loi-ngan
  shortUnit?: string;
  roundingRule?: string;
  tolerance?: number;
  isHighSchoolGradMode?: boolean;
  formulaLatex?: string;
  imageDataUrl?: string;
  circuitSvg?: string;
  graphData?: QuestionGraphData;
  tableData?: QuestionTableData;
  solution: string;
  updatedAt?: string;
}

export type ExamType =
  | 'thuong-xuyen'
  | 'giua-ky'
  | 'cuoi-ky'
  | 'tot-nghiep-thpt'
  | 'on-tap'
  | 'chuyen-de';

export interface ExamConfig {
  mcCount: number;
  tfCount: number;
  saCount: number;
  durationMinutes: number;
  totalScore: number;
  mcScoreEach?: number;
  tfScoreMax?: number;
  saScoreEach?: number;
}

export interface ExamMatrixRow {
  topic: string;
  nb: number;
  th: number;
  vd: number;
  vdc: number;
  points?: number;
}

export interface ExamSpecRow {
  topic: string;
  level: CognitiveLevel;
  requirement: string;
  questionCount: number;
  questionNumbers?: string;
}

export interface ExamShuffleConfig {
  examSetId: string;
  baseExamId: string;
  seed: string;
  salt: number;
  variantIndex: number;
  questionOrder: string[];
  optionOrders: Record<string, number[]>;
  statementOrders: Record<string, number[]>;
  lockedOptionQuestionIds: string[];
  lockedStatementQuestionIds: string[];
  fingerprint: string;
}

export interface ExamSet {
  id: string;
  title: string;
  subject?: string;
  grade: GradeLevel;
  semester?: 1 | 2 | 'Cả năm';
  examType?: ExamType;
  durationMinutes: number;
  totalScore: number;
  startCode: string;
  codes: string[];
  examIds: string[];
  baseQuestionIds: string[];
  createdAt: string;
  updatedAt?: string;
  locked?: boolean;
  specialShuffleNotes?: string[];
}

export interface ExamPaper {
  id: string;
  title: string;
  subject?: string;
  grade: GradeLevel;
  semester?: 1 | 2 | 'Cả năm';
  examType?: ExamType;
  examCode?: string;
  examSetId?: string;
  durationMinutes: number;
  createdAt: string;
  updatedAt?: string;
  teacherNote?: string;
  questionIds: string[];
  questionSnapshots?: Record<string, QuestionItem>;
  questionScores?: Record<string, number>;
  totalScore?: number;
  examConfig?: ExamConfig;
  scopeChapters?: string[];
  isComplete?: boolean;
  matrixData?: ExamMatrixRow[];
  specsData?: ExamSpecRow[];
  specsOutdated?: boolean;
  solutionOutdatedIds?: string[];
  published?: boolean;
  locked?: boolean;
  parentExamId?: string;
  versionLabel?: string;
  shuffleMeta?: ExamShuffleConfig;
  specialShuffleNotes?: string[];
}

export type TeachingBoardTool =
  | 'select'
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'text'
  | 'math'
  | 'line'
  | 'arrow'
  | 'vector'
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'angle'
  | 'physics'
  | 'graph'
  | 'circuit'
  | 'image'
  | 'table'
  | 'question'
  | 'experiment-image'
  | 'experiment-sim'
  | 'solver';

export type PhysicsShapeKind =
  | 'block'
  | 'particle'
  | 'incline'
  | 'spring'
  | 'pendulum'
  | 'pulley'
  | 'car'
  | 'vector-force'
  | 'charge-pos'
  | 'charge-neg'
  | 'magnet'
  | 'coil'
  | 'resistor'
  | 'source'
  | 'capacitor'
  | 'ammeter'
  | 'voltmeter'
  | 'switch'
  | 'lens-conv'
  | 'lens-div'
  | 'mirror'
  | 'ray'
  | 'graph-motion'
  | 'graph-oscillation'
  | 'graph-wave'
  | 'graph-thermo-electric';

export interface TeachingBoardStroke {
  id: string;
  points: { x: number; y: number }[];
  color: string;
  width: number;
  opacity: number;
  kind: 'pen' | 'highlighter';
}

export type TeachingBoardObjectKind =
  | 'text'
  | 'math'
  | 'line'
  | 'arrow'
  | 'vector'
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'angle'
  | 'physics'
  | 'graph'
  | 'circuit'
  | 'image'
  | 'table'
  | 'question'
  | 'solution-card'
  | 'experiment-image'
  | 'experiment-sim'
  | 'solver';

export interface TeachingBoardObject {
  id: string;
  kind: TeachingBoardObjectKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scale: number;
  color: string;
  strokeWidth: number;
  label?: string;
  text?: string;
  fontSize?: number;
  latex?: string;
  physicsShape?: PhysicsShapeKind;
  graphData?: QuestionGraphData;
  circuitSvg?: string;
  imageDataUrl?: string;
  tableData?: QuestionTableData;
  questionData?: QuestionItem;
  showAnswerOnBoard?: boolean;
  showSolutionOnBoard?: boolean;
  experimentId?: string;
  experimentParams?: Record<string, number>;
  solverSummary?: {
    title: string;
    formulaLatex: string;
    resultText: string;
    steps: string[];
  };
}

export interface TeachingBoardSlide {
  id: string;
  title: string;
  background: 'white-grid' | 'white-plain' | 'chalkboard';
  strokes: TeachingBoardStroke[];
  objects: TeachingBoardObject[];
}

export interface TeachingBoardLecture {
  id: string;
  title: string;
  grade?: GradeLevel;
  updatedAt: string;
  slides: TeachingBoardSlide[];
}

export interface ClassGroup {
  id: string;
  name: string;
  grade: GradeLevel;
  academicYear: string;
  teacherNote: string;
}

export interface StudentRecord {
  id: string;
  name: string;
  code: string;
  classId: string;
  parentName: string;
  completedLabIds: string[];
  averageScore: number;
  teacherComment: string;
}

export interface AssignmentTask {
  id: string;
  title: string;
  classId: string;
  experimentId?: string;
  examId?: string;
  dueDate: string;
  instructions: string;
  submittedStudentIds: string[];
}

export interface ExamResult {
  id: string;
  studentId: string;
  examTitle: string;
  grade: GradeLevel;
  score: number;
  maxScore: number;
  completedAt: string;
  topicBreakdown: { topic: string; percent: number }[];
}

export interface SavedLabSnapshot {
  id: string;
  experimentId: string;
  experimentTitle: string;
  savedAt: string;
  authorRole: UserRole;
  params: Record<string, number>;
  trials: { index: number; x: number; y: number; note: string }[];
  conclusion: string;
}

export type NavSectionId =
  | 'home'
  | 'grade-10'
  | 'grade-11'
  | 'grade-12'
  | 'lab-hub'
  | 'space-3d'
  | 'circuit-studio'
  | 'electric-field'
  | 'optical-bench'
  | 'measurement-lab'
  | 'encyclopedia'
  | 'formulas'
  | 'solver'
  | 'unit-converter'
  | 'practice'
  | 'drawing-studio'
  | 'formula-editor'
  | 'whiteboard'
  | 'worksheets'
  | 'lab-sheets'
  | 'question-bank'
  | 'exam-matrix'
  | 'exam-specs'
  | 'exam-builder'
  | 'exam-repo'
  | 'exam-shuffle'
  | 'answer-sheet'
  | 'results'
  | 'classes'
  | 'students'
  | 'assignments'
  | 'assign-homework'
  | 'assign-test'
  | 'online-exam-admin'
  | 'assign-lab'
  | 'monitoring'
  | 'grading'
  | 'teacher-overview'
  | 'reports'
  | 'student-overview'
  | 'student-tasks'
  | 'student-exam-room'
  | 'student-lab-reports'
  | 'student-notifications'
  | 'offline-manager'
  | 'user-guide'
  | 'oscilloscope'
  | 'sensor-lab'
  | 'video-tracker'
  | 'power-grid'
  | 'physics-games'
  | 'abcd-cards'
  | 'physics-benchmark'
  | 'account';
