CREATE TABLE "PerformanceLeaderboard" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PerformanceLeaderboard_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PerformanceLeaderboard_points_check" CHECK ("points" BETWEEN 1 AND 10)
);
CREATE UNIQUE INDEX "PerformanceLeaderboard_employee_id_date_key" ON "PerformanceLeaderboard"("employee_id", "date");
CREATE INDEX "PerformanceLeaderboard_date_employee_id_points_idx" ON "PerformanceLeaderboard"("date", "employee_id", "points");
ALTER TABLE "PerformanceLeaderboard" ADD CONSTRAINT "PerformanceLeaderboard_employee_id_fkey"
    FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
