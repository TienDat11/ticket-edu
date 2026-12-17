import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '#src/config/config.module';
import { PrismaService } from '#src/prisma.service';
import { HealthController } from '#src/health.controller';
import { AuthGuard } from '#src/auth/auth.guard';
import { AuthController } from '#src/auth/auth.controller';
import { ErrorsFilter } from '#src/common/errors.filter';
import { AuditService } from '#src/audit/audit.service';
import { AuditController } from '#src/audit/audit.controller';
import { MeController } from '#src/me/me.controller';
import { CoursesController, GroupsController } from '#src/courses/courses.controller';
import { CoursesService } from '#src/courses/courses.service';
import { GroupService } from '#src/groups/group.service';
import { TasksService } from '#src/tasks/tasks.service';
import { GroupTasksController, TasksController } from '#src/tasks/tasks.controller';
import { EvidenceService } from '#src/evidence/evidence.service';
import { EvidenceController, GroupEvidenceController } from '#src/evidence/evidence.controller';
import { AssignmentsService } from '#src/assignments/assignments.service';
import { SubmissionsService } from '#src/submissions/submissions.service';
import { ContributionService } from '#src/submissions/contribution.service';
import {
  AssignmentsController,
  ContributionController,
  MyAssignmentsController,
} from '#src/submissions/submissions.controller';
import { AssessmentsModule } from '#src/assessments/assessments.module';
import { ArchiveModule } from '#src/archive/archive.module';

/**
 * CoreModule: hạ tầng và nghiệp vụ dùng chung (DB, audit, học phần, nhóm, việc, minh chứng,
 * bài nộp, báo cáo đóng góp, guard, filter). @Global để module thêm sau chỉ cần inject.
 */
@Global()
@Module({
  providers: [
    PrismaService,
    AuditService,
    CoursesService,
    GroupService,
    TasksService,
    EvidenceService,
    AssignmentsService,
    SubmissionsService,
    ContributionService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: ErrorsFilter },
  ],
  exports: [
    PrismaService,
    AuditService,
    CoursesService,
    GroupService,
    TasksService,
    EvidenceService,
    AssignmentsService,
    SubmissionsService,
    ContributionService,
  ],
})
export class CoreModule {}

@Module({
  imports: [ConfigModule, CoreModule, AssessmentsModule, ArchiveModule],
  controllers: [
    HealthController,
    AuthController,
    AuditController,
    MeController,
    CoursesController,
    GroupsController,
    GroupTasksController,
    TasksController,
    GroupEvidenceController,
    EvidenceController,
    MyAssignmentsController,
    AssignmentsController,
    ContributionController,
  ],
})
export class AppModule {}
