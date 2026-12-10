import { z } from "zod";
import { CONTACT_TOPICS, type ContactTopic } from "@/data/contact-topics";

export { CONTACT_TOPICS, type ContactTopic };

export const ContactInput = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(100, "Keep your name under 100 characters."),
  email: z.string().trim().toLowerCase().email("Enter an email address like name@example.com."),
  topic: z.enum(Object.keys(CONTACT_TOPICS) as [ContactTopic, ...ContactTopic[]], { message: "Choose what your message is about." }),
  message: z.string().trim().min(10, "Write at least 10 characters.").max(5000, "Keep your message under 5,000 characters."),
});
