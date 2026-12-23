import type { WrittenCourse } from "../written";
import { QUANTUM_BASICS } from "./quantumBasics";
import { QUANTUM_GATES } from "./quantumGates";
import { QUANTUM_PROGRAMMING } from "./quantumProgramming";

/** Every written course, in the order it is listed. */
export const WRITTEN_COURSES: readonly WrittenCourse[] = [QUANTUM_BASICS, QUANTUM_PROGRAMMING, QUANTUM_GATES];
