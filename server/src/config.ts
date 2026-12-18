import "dotenv/config";

export const config = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: process.env.JWT_SECRET ?? "dev-secret-change-me",
  databaseUrl: process.env.DATABASE_URL || "",
  mlServiceUrl: process.env.ML_SERVICE_URL ?? "http://localhost:8000",
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173",
};
