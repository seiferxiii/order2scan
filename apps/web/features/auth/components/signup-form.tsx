"use client";

import { Link } from "next-view-transitions";

import { useSignupForm } from "@/features/auth/hooks/use-signup-form";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@repo/ui/components/ui/field";
import { Input } from "@repo/ui/components/ui/input";
import { InputPassword } from "@repo/ui/components/ui/input-password";
import { cn } from "@repo/ui/lib/utils";

export function SignupForm({ className, ...props }: React.ComponentProps<"div">) {
  const { form, onSubmit } = useSignupForm();
  const { errors, isSubmitting } = form.formState;

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Create your restaurant workspace</CardTitle>
          <CardDescription>
            Set up your owner account, merchant profile, and first store.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={onSubmit}>
            <FieldGroup>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!errors.fullName}>
                  <FieldLabel htmlFor="fullName">Owner name</FieldLabel>
                  <Input
                    id="fullName"
                    type="text"
                    placeholder="Maria Santos"
                    autoComplete="name"
                    aria-invalid={!!errors.fullName}
                    {...form.register("fullName")}
                  />
                  <FieldError errors={[errors.fullName]} />
                </Field>

                <Field data-invalid={!!errors.email}>
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input
                    id="email"
                    type="email"
                    placeholder="owner@example.com"
                    autoComplete="email"
                    aria-invalid={!!errors.email}
                    {...form.register("email")}
                  />
                  <FieldError errors={[errors.email]} />
                </Field>
              </div>

              <Field data-invalid={!!errors.contactNumber}>
                <FieldLabel htmlFor="contactNumber">Owner contact number</FieldLabel>
                <Input
                  id="contactNumber"
                  type="tel"
                  placeholder="+63 917 000 0000"
                  autoComplete="tel"
                  aria-invalid={!!errors.contactNumber}
                  {...form.register("contactNumber")}
                />
                <FieldError errors={[errors.contactNumber]} />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!errors.merchantName}>
                  <FieldLabel htmlFor="merchantName">Merchant name</FieldLabel>
                  <Input
                    id="merchantName"
                    type="text"
                    placeholder="Santos Food Group"
                    aria-invalid={!!errors.merchantName}
                    {...form.register("merchantName")}
                  />
                  <FieldError errors={[errors.merchantName]} />
                </Field>

                <Field data-invalid={!!errors.merchantSlug}>
                  <FieldLabel htmlFor="merchantSlug">Merchant slug</FieldLabel>
                  <Input
                    id="merchantSlug"
                    type="text"
                    placeholder="santos-food"
                    aria-invalid={!!errors.merchantSlug}
                    {...form.register("merchantSlug")}
                  />
                  <FieldError errors={[errors.merchantSlug]} />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!errors.storeName}>
                  <FieldLabel htmlFor="storeName">First store name</FieldLabel>
                  <Input
                    id="storeName"
                    type="text"
                    placeholder="Santos Cafe Makati"
                    aria-invalid={!!errors.storeName}
                    {...form.register("storeName")}
                  />
                  <FieldError errors={[errors.storeName]} />
                </Field>

                <Field data-invalid={!!errors.storeSlug}>
                  <FieldLabel htmlFor="storeSlug">Store slug</FieldLabel>
                  <Input
                    id="storeSlug"
                    type="text"
                    placeholder="santos-cafe-makati"
                    aria-invalid={!!errors.storeSlug}
                    {...form.register("storeSlug")}
                  />
                  <FieldError errors={[errors.storeSlug]} />
                </Field>
              </div>

              <Field data-invalid={!!errors.storeAddress}>
                <FieldLabel htmlFor="storeAddress">Store address</FieldLabel>
                <Input
                  id="storeAddress"
                  type="text"
                  placeholder="123 Salcedo Street, Makati City"
                  autoComplete="street-address"
                  aria-invalid={!!errors.storeAddress}
                  {...form.register("storeAddress")}
                />
                <FieldError errors={[errors.storeAddress]} />
              </Field>

              <Field data-invalid={!!errors.storeContactNumber}>
                <FieldLabel htmlFor="storeContactNumber">Store contact number</FieldLabel>
                <Input
                  id="storeContactNumber"
                  type="tel"
                  placeholder="+63 2 8123 4567"
                  autoComplete="tel"
                  aria-invalid={!!errors.storeContactNumber}
                  {...form.register("storeContactNumber")}
                />
                <FieldError errors={[errors.storeContactNumber]} />
              </Field>

              <Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!errors.password}>
                    <FieldLabel htmlFor="password">Password</FieldLabel>
                    <InputPassword
                      id="password"
                      placeholder="Password"
                      autoComplete="new-password"
                      aria-invalid={!!errors.password}
                      {...form.register("password")}
                    />
                    <FieldError errors={[errors.password]} />
                  </Field>

                  <Field data-invalid={!!errors.confirmPassword}>
                    <FieldLabel htmlFor="confirmPassword">Confirm Password</FieldLabel>
                    <InputPassword
                      id="confirmPassword"
                      placeholder="Confirm password"
                      autoComplete="new-password"
                      aria-invalid={!!errors.confirmPassword}
                      {...form.register("confirmPassword")}
                    />
                    <FieldError errors={[errors.confirmPassword]} />
                  </Field>
                </div>
                <FieldDescription>Must be at least 8 characters long.</FieldDescription>
              </Field>

              <Field data-invalid={!!errors.root}>
                <FieldError errors={[errors.root]} />
              </Field>

              <Field>
                <Button type="submit" disabled={isSubmitting}>
                  Create workspace
                </Button>
                <FieldDescription className="text-center">
                  Already have an account? <Link href="/sign-in">Sign in</Link>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      <FieldDescription className="px-6 text-center">
        By clicking continue, you agree to our <Link href="/terms">Terms of Service</Link> and{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </FieldDescription>
    </div>
  );
}
