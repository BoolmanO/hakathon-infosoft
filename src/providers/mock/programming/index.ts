import type { CourseInfo, CourseModule } from "../../types";
import { module01 } from "./module-01";
import { module02 } from "./module-02";
import { module03 } from "./module-03";
import { module04 } from "./module-04";
import { module05 } from "./module-05";

export const programmingCourse: CourseInfo = {
  id: "programming-python",
  title: "Программирование на Python",
  description: "Курс от простых программ и тестов до обработки файлов и асинхронного проекта.",
};

export const programmingModules: CourseModule[] = [module01, module02, module03, module04, module05];
