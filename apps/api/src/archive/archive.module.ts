import { Module } from '@nestjs/common';
import { ArchiveController } from '#src/archive/archive.controller';
import { ArchiveService } from '#src/archive/archive.service';
import { ArchiveSearchClient } from '#src/archive/archive-search.client';

/**
 * Module kho bài (T11). PrismaService/AuditService/APP_ENV đến từ CoreModule và
 * ConfigModule (đều @Global), nên module này không cần import thêm.
 * AppModule chỉ cần thêm: `imports: [..., ArchiveModule]`.
 */
@Module({
  controllers: [ArchiveController],
  providers: [ArchiveService, ArchiveSearchClient],
  exports: [ArchiveService],
})
export class ArchiveModule {}
