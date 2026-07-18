"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "convex/react";
import { useTransitionRouter } from "next-view-transitions";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { api } from "@repo/backend/convex/_generated/api";

import type { Resolver } from "react-hook-form";

const signupFormSchema = z
  .object({
    fullName: z.string().min(2, "Full name must be at least 2 characters"),
    email: z.string().email("Enter a valid email address"),
    contactNumber: z.string().optional(),
    merchantName: z.string().min(2, "Merchant name must be at least 2 characters"),
    merchantSlug: z
      .string()
      .min(3, "Merchant slug must be at least 3 characters")
      .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and dashes only"),
    storeName: z.string().min(2, "Store name must be at least 2 characters"),
    storeSlug: z
      .string()
      .min(3, "Store slug must be at least 3 characters")
      .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and dashes only"),
    storeAddress: z.string().optional(),
    storeContactNumber: z.string().optional(),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string().min(8, "Confirm your password"),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

const signupResolver = zodResolver(
  signupFormSchema as unknown as Parameters<typeof zodResolver>[0],
) as unknown as Resolver<SignupFormValues>;

export type SignupFormValues = z.infer<typeof signupFormSchema>;

export function useSignupForm() {
  const router = useTransitionRouter();
  const { signIn } = useAuthActions();
  const createMerchant = useMutation(api.scan2order.onboarding.createMerchant);
  const form = useForm<SignupFormValues>({
    resolver: signupResolver,
    mode: "onChange",
    defaultValues: {
      fullName: "",
      email: "",
      contactNumber: "",
      merchantName: "",
      merchantSlug: "",
      storeName: "",
      storeSlug: "",
      storeAddress: "",
      storeContactNumber: "",
      password: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(values: SignupFormValues) {
    form.clearErrors("root");

    const formData = new FormData();
    formData.set("flow", "signUp");
    formData.set("email", values.email);
    formData.set("password", values.password);
    formData.set("fullName", values.fullName);
    formData.set("name", values.fullName);

    try {
      await signIn("password", formData);
      await createMerchant({
        merchantName: values.merchantName,
        merchantSlug: values.merchantSlug,
        ownerName: values.fullName,
        contactEmail: values.email,
        contactNumber: optionalValue(values.contactNumber),
        storeName: values.storeName,
        storeSlug: values.storeSlug,
        storeAddress: optionalValue(values.storeAddress),
        storeContactNumber: optionalValue(values.storeContactNumber),
      });
      router.push("/dashboard");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unable to sign up. Please try again.";
      form.setError("root", { message });
    }
  }

  return {
    form,
    onSubmit: form.handleSubmit(onSubmit),
  };
}

function optionalValue(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
