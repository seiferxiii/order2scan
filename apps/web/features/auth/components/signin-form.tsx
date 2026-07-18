"use client";

import { Link } from "next-view-transitions";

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

import { useSigninForm } from "../hooks/use-signin-form";

export function SigninForm({ className, ...props }: React.ComponentProps<"div">) {
  const { form, onSubmit } = useSigninForm();
  const { errors, isSubmitting } = form.formState;

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Staff sign in</CardTitle>
          <CardDescription>
            Enter the email and password for your merchant staff account.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form noValidate onSubmit={onSubmit}>
            <FieldGroup>
              <Field data-invalid={!!errors.email}>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  placeholder="m@example.com"
                  autoComplete="email"
                  aria-invalid={!!errors.email}
                  {...form.register("email")}
                />
                <FieldError errors={[errors.email]} />
              </Field>

              <Field data-invalid={!!errors.password}>
                <div className="flex items-center">
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <Link
                    href="/forgot-password"
                    className="ml-auto text-sm underline-offset-4 hover:underline"
                  >
                    Forgot your password?
                  </Link>
                </div>
                <InputPassword
                  id="password"
                  placeholder="Password"
                  autoComplete="current-password"
                  aria-invalid={!!errors.password}
                  {...form.register("password")}
                />
                <FieldError errors={[errors.password]} />
              </Field>

              <Field data-invalid={!!errors.root}>
                <FieldError errors={[errors.root]} />
              </Field>

              <Field>
                <Button type="submit" disabled={isSubmitting}>
                  Sign in
                </Button>
                <FieldDescription className="text-center">
                  Opening a new merchant? <Link href="/sign-up">Create workspace</Link>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      <FieldDescription className="px-6 text-center">
        Customer ordering does not require sign in. Guests should scan a table QR code.
      </FieldDescription>
    </div>
  );
}
