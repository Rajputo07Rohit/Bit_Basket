import { fakerEN_IN as faker } from "@faker-js/faker";
import { DEMO_PHONE, HOSTELS } from "../constants";
import type { User } from "../types";

faker.seed(2026);

/** The logged-in demo student. */
export const demoUser: User = {
  id: "u1", email: "21bcs1234@bitmesra.ac.in", name: "Aarav Sharma", rollNo: "BTECH/10234/21",
  hostel: "Hostel 5", room: "204", phone: DEMO_PHONE,
};

const branches = ["bcs", "bec", "bee", "bme", "bce", "bph", "bch"];

export const users: User[] = [
  demoUser,
  ...Array.from({ length: 20 }, (_, i): User => {
    const year = faker.helpers.arrayElement([21, 22, 23, 24]);
    const branch = faker.helpers.arrayElement(branches);
    const num = faker.number.int({ min: 1000, max: 9999 });
    return {
      id: `u${i + 2}`,
      email: `${year}${branch}${num}@bitmesra.ac.in`,
      name: faker.person.fullName(),
      rollNo: `BTECH/${faker.number.int({ min: 10000, max: 19999 })}/${year}`,
      hostel: faker.helpers.arrayElement(HOSTELS),
      room: String(faker.number.int({ min: 1, max: 4 }) * 100 + faker.number.int({ min: 1, max: 40 })),
      phone: faker.string.numeric({ length: 10, allowLeadingZeros: false }).replace(/^[0-5]/, "9"),
    };
  }),
];
