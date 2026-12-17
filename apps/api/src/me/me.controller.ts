import { Controller, Get } from '@nestjs/common';
import type { Actor } from '#src/access/permissions';
import { ActorDecorator } from '#src/common/actor.decorator';
import { CoursesService, type MyCourse } from '#src/courses/courses.service';

@Controller('me')
export class MeController {
  constructor(private readonly courses: CoursesService) {}

  /** Giảng viên: lớp mình dạy; trưởng khoa: mọi lớp của khoa. Vai trò khác 403. */
  @Get('courses')
  async myCourses(@ActorDecorator() actor: Actor): Promise<MyCourse[]> {
    return this.courses.taughtCoursesFor(actor);
  }
}
