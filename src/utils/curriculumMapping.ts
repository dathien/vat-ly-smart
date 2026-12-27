import { CURRICULUM_DATA } from '../data/curriculum';
import { ALL_EXPERIMENTS } from '../data/experiments';
import { SIMULATIONS_3D } from '../data/simulations3d';
import {
  CurriculumChapter,
  CurriculumLesson,
  ExperimentDef,
  GradeLevel,
  Sim3DDef,
} from '../types/physics';

export interface LessonRef {
  grade: GradeLevel;
  chapterId: string;
  chapterTitle: string;
  semester: 1 | 2 | 'Chuyên đề';
  lessonId: string;
  lessonNumber?: string;
  title: string;
  knowledgeType: CurriculumLesson['knowledgeType'];
}

export interface LessonSimulationMapping {
  lesson: CurriculumLesson;
  chapter: CurriculumChapter;
  grade: GradeLevel;
  experiments2D: ExperimentDef[];
  sims3D: Sim3DDef[];
  has2D: boolean;
  has3D: boolean;
  isTheoryFocused: boolean;
}

const expById = new Map<string, ExperimentDef>(ALL_EXPERIMENTS.map((e) => [e.id, e]));
const simById = new Map<string, Sim3DDef>(SIMULATIONS_3D.map((s) => [s.id, s]));

const lessonMap = new Map<string, LessonSimulationMapping>();
const lessonsByExpId = new Map<string, LessonRef[]>();
const lessonsBySimId = new Map<string, LessonRef[]>();

for (const gradeBlock of CURRICULUM_DATA) {
  for (const chapter of gradeBlock.chapters) {
    for (const lesson of chapter.lessons) {
      const experiments2D = lesson.experimentIds
        .map((id) => expById.get(id))
        .filter((e): e is ExperimentDef => Boolean(e));
      const sims3D = lesson.sim3dIds
        .map((id) => simById.get(id))
        .filter((s): s is Sim3DDef => Boolean(s));

      const mapping: LessonSimulationMapping = {
        lesson,
        chapter,
        grade: gradeBlock.grade,
        experiments2D,
        sims3D,
        has2D: experiments2D.length > 0,
        has3D: sims3D.length > 0,
        isTheoryFocused: experiments2D.length === 0 && sims3D.length === 0,
      };
      lessonMap.set(lesson.id, mapping);

      const ref: LessonRef = {
        grade: gradeBlock.grade,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        semester: chapter.semester,
        lessonId: lesson.id,
        lessonNumber: lesson.lessonNumber,
        title: lesson.title,
        knowledgeType: lesson.knowledgeType,
      };

      for (const exp of experiments2D) {
        const list = lessonsByExpId.get(exp.id) || [];
        list.push(ref);
        lessonsByExpId.set(exp.id, list);
      }
      for (const sim of sims3D) {
        const list = lessonsBySimId.get(sim.id) || [];
        list.push(ref);
        lessonsBySimId.set(sim.id, list);
      }
    }
  }
}

export function getLessonMapping(lessonId: string | undefined | null): LessonSimulationMapping | undefined {
  if (!lessonId) return undefined;
  return lessonMap.get(lessonId);
}

export function getLessonsForExperiment(expId: string): LessonRef[] {
  return lessonsByExpId.get(expId) || [];
}

export function getLessonsForSim3D(simId: string): LessonRef[] {
  return lessonsBySimId.get(simId) || [];
}

export function getCurriculumMappingStats() {
  let totalLessons = 0;
  let lessonsWith2D = 0;
  let lessonsWith3D = 0;
  let lessonsWithout3D = 0;
  let brokenExpLinks = 0;
  let brokenSimLinks = 0;

  for (const gradeBlock of CURRICULUM_DATA) {
    for (const ch of gradeBlock.chapters) {
      for (const lesson of ch.lessons) {
        totalLessons++;
        const m = lessonMap.get(lesson.id);
        if (m?.has2D) lessonsWith2D++;
        if (m?.has3D) lessonsWith3D++;
        else lessonsWithout3D++;
        brokenExpLinks += lesson.experimentIds.filter((id) => !expById.has(id)).length;
        brokenSimLinks += lesson.sim3dIds.filter((id) => !simById.has(id)).length;
      }
    }
  }

  return {
    totalLessons,
    totalExperiments2D: ALL_EXPERIMENTS.length,
    totalSimulations3D: SIMULATIONS_3D.length,
    lessonsWith2D,
    lessonsWith3D,
    lessonsWithout3D,
    brokenExpLinks,
    brokenSimLinks,
    unlinkedSims3D: SIMULATIONS_3D.filter((s) => (lessonsBySimId.get(s.id) || []).length === 0).map(
      (s) => s.id
    ),
  };
}
