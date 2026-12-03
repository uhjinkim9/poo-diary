import { Body, Controller, Get, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { AuthGuard } from "../auth/auth.guard";
import { CreateFoodEntryDto } from "./dto/create-food-entry.dto";
import { FoodService } from "./food.service";
@UseGuards(AuthGuard) @Controller("food") export class FoodController { constructor(private readonly food: FoodService) {} @Get() all(@Req() req: FastifyRequest) { return this.food.all(req.authPrincipal!); } @Get("suggestions") suggestions(@Req() req: FastifyRequest, @Query("q") q = "") { return this.food.suggestions(req.authPrincipal!, q); } @Post() create(@Req() req: FastifyRequest, @Body() dto: CreateFoodEntryDto) { return this.food.create(req.authPrincipal!, dto); } }
