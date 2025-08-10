import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SwapsModule } from './swaps/swaps.module';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SwapEntity } from './swaps/swap.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => {
        const url =
          process.env.DATABASE_URL ||
          'postgresql://postgres:1234@localhost:5432/swaps';
        return {
          type: 'postgres',
          url,
          entities: [SwapEntity],
          synchronize: true,
          ssl: false,
        } as const;
      },
    }),
    SwapsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
