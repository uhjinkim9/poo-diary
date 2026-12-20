import { IsIn, IsString, MaxLength, MinLength } from "class-validator";
import type { SuggestionScope } from "@poo-diary/shared";

// shared 패키지와 같은 값이다. API는 공용 패키지를 타입으로만 쓰므로 여기서 한 번 더 둔다.
const SUGGESTION_SCOPES: readonly SuggestionScope[] = [
  "food",
  "exercise",
  "gym",
];

export class HideSuggestionDto {
  @IsIn(SUGGESTION_SCOPES) scope!: SuggestionScope;

  @IsString() @MinLength(1) @MaxLength(200) label!: string;
}
