/** What an app and a lesson about it tell each other. Watch's frame sets this before the app loads, and nothing else ever does:
 * see docs/watch.md#lessons. An app that finds it is being learned, in memory that goes away with the frame. */
export interface LessonHost {
  /** The learner's setup as an ordinary address of the app. It holds a configuration, never an answer or a score. */
  setup?: () => Promise<string>;
  /** Back to where the lesson happens, from wherever the learner went. */
  back?: () => void;
}
declare global { interface Window { tunoLesson?: LessonHost } }
/** There is no microphone in a lesson, so an app does not offer it there. */
export const lessonHost = (): LessonHost | undefined => window.tunoLesson;
