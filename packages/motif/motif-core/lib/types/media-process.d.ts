/** Media process adapter using the Host's managed process range, never a shell. */
import type { SubprocessHandle, SubprocessSpawnSpec } from '@deepseek-ai/dsh-subprocess';
import type { ProcessRunner } from './media-pipeline.ts';
/** Bind media commands to bounded output and whole-range termination. */
export declare function managedMediaRunner(spawn: (spec: SubprocessSpawnSpec) => SubprocessHandle): ProcessRunner;
//# sourceMappingURL=media-process.d.ts.map