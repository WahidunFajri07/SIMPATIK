import type { NextConfig } from "next";
const config: NextConfig = {
  serverExternalPackages: ["@prisma/client", "exceljs"],
  devIndicators: false,
};
export default config;
