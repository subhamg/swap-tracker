import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SwapsModule } from './swaps/swaps.module';

@Module({
  imports: [SwapsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
