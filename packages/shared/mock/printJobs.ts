import type { PrintJob } from "../types";

export const printJobs: PrintJob[] = [
  { id: "pj1", orderId: "o3", userId: "u1", fileName: "DSA_Lab_Record.pdf", pages: 40,
    options: { color: "bw", sides: "single", copies: 1, binding: "spiral" }, price: 11000, status: "printed", createdAt: "2026-11-18T09:15:00+05:30" },
  { id: "pj2", orderId: "o104", userId: "u3", fileName: "Minor_Project_Report.pdf", pages: 62,
    options: { color: "bw", sides: "double", copies: 2, binding: "spiral" }, price: 25840, status: "queued", createdAt: "2026-11-18T10:05:00+05:30" },
  { id: "pj3", orderId: "o107", userId: "u7", fileName: "Poster_TechFest.pdf", pages: 2,
    options: { color: "color", sides: "single", copies: 5, binding: "none" }, price: 10000, status: "printing", createdAt: "2026-11-18T10:22:00+05:30" },
];
