import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SwapsModule } from './swaps/swaps.module';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), SwapsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
