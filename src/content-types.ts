import type { LessonResponse } from './shared';

/** Hidden tests are NOT here: only the judge workflow reads them, straight from the repository. */
export interface ServerLesson extends LessonResponse {
  moduleId: string;
}

export interface Bundle {
  course: {
    title: string;
    tagline: string;
    modules: { id: string; title: string; lessonIds: string[] }[];
  };
  lessons: Record<string, ServerLesson>;
}
