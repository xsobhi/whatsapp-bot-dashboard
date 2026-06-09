import { IsString, Length } from "class-validator";

export class LoginDto {
    @IsString()
    @Length(2, 64)
    username!: string;

    @IsString()
    @Length(4, 256)
    password!: string;
}
