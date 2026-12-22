"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useForm, useFieldArray, type FieldErrors, type UseFormRegister, type UseFormSetValue, type UseFormWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/context/AuthContext";
import api from "@/lib/axios";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { auth } from "@/lib/firebaseClient";
import { updateProfile } from "firebase/auth";
import {
  Save, User, AlertCircle, Plus, Trash2, CreditCard, MessageCircle, Phone,
  Upload, X, QrCode, ChevronDown, Loader2, Inbox, Bell,
} from "lucide-react";
import { PaymentChannel } from "@/models/admin";
import { card } from "../components/dashboard-utils";
import { cn } from "@/lib/utils";
import jsQR from "jsqr";
import QRCode from "react-qr-code";

// ─── CHANNEL PRESETS ──────────────────────────────────────────────────────────
const CHANNEL_PRESETS = [
  { label: "GCash",      color: "#0066FF", bg: "#EFF6FF" },
  { label: "Maya",       color: "#00B14F", bg: "#ECFDF5" },
  { label: "BPI",        color: "#B91C1C", bg: "#FEF2F2" },
  { label: "BDO",        color: "#1D4ED8", bg: "#EFF6FF" },
  { label: "UnionBank",  color: "#7C3AED", bg: "#F5F3FF" },
  { label: "Metrobank",  color: "#B45309", bg: "#FFFBEB" },
  { label: "Maribank",   color: "#EA580C", bg: "#FFF7ED" },
  { label: "GoTyme",     color: "#0284C7", bg: "#F0F9FF" },
  { label: "Other",      color: "#52525B", bg: "#F4F4F5" },
];

function getPreset(channel: string) {
  return CHANNEL_PRESETS.find(p => p.label === channel) ?? CHANNEL_PRESETS[CHANNEL_PRESETS.length - 1];
}

// ─── ZOD SCHEMA ───────────────────────────────────────────────────────────────
const paymentChannelSchema = z.object({
  id: z.string(),
  channel: z.string().min(1, "Select a channel"),
  account_number: z.string().min(1, "Account number is required"),
  account_name: z.string().optional(),
  qr_data: z.string().optional(),
  instructions: z.string().optional(),
});

const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(50, "Name is too long"),
  messenger: z.string().optional(),
  viber: z.string().optional(),
  payment_channels: z.array(paymentChannelSchema),
  allow_requests: z.boolean(),
  reminder_email: z.union([z.literal(""), z.string().email("Enter a valid email address")]),
});

type FormValues = z.infer<typeof profileSchema>;

// ─── SHARED PIECES ────────────────────────────────────────────────────────────
const field = "h-9 rounded-lg border-zinc-200 text-sm";
const focus = "outline-none focus-visible:ring-[3px] focus-visible:ring-primary/50";

function Section({
  icon: Icon,
  tone,
  title,
  description,
  action,
  children,
}: {
  icon: typeof User;
  tone: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={cn(card, "p-4")}>
      <div className="mb-3 flex items-center gap-3">
        <div className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", tone)}>
          <Icon className="size-4" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold tracking-tight">{title}</h2>
          <p className="text-xs text-zinc-500">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: React.ReactNode;
  hint?: string;
  error?: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
        {label}
        {hint && <span className="font-normal text-zinc-400">{hint}</span>}
      </label>
      {children}
      {error && (
        <p role="alert" className="flex items-center gap-1 text-[11px] font-semibold text-red-600">
          <AlertCircle className="size-3" aria-hidden />
          {error}
        </p>
      )}
    </div>
  );
}

// ─── QR SCANNER BUTTON ─────────────────────────────────────────────────────────
function QrScanner({
  current,
  onScanned,
  onRemoved,
}: {
  current?: string;
  onScanned: (data: string) => void;
  onRemoved: () => void;
}) {
  const [scanning, setScanning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    setScanning(true);
    const reader = new FileReader();
    reader.onerror = () => {
      setScanning(false);
      toast.error("Could not read that file");
    };
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => {
        setScanning(false);
        toast.error("Could not open that image");
      };
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code) {
            onScanned(code.data);
            toast.success("QR code decoded successfully");
          } else {
            toast.error("Could not find a valid QR code in the image");
          }
        }
        setScanning(false);
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) handleFile(f);
        e.target.value = "";
      }}
    />
  );

  if (current) {
    return (
      <div className="flex items-center gap-3">
        <div className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white p-1.5">
          <QRCode value={current} size={44} style={{ width: "100%", height: "100%" }} />
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className={cn("flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50", focus)}
          >
            <Upload className="size-3" aria-hidden /> Replace
          </button>
          <button
            type="button"
            onClick={onRemoved}
            className={cn("flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50", focus)}
          >
            <X className="size-3" aria-hidden /> Remove
          </button>
        </div>
        {fileInput}
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={scanning}
      onClick={() => inputRef.current?.click()}
      className={cn("flex h-9 items-center gap-2 rounded-lg border border-dashed border-zinc-300 px-3 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 disabled:opacity-50", focus)}
    >
      {scanning ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <QrCode className="size-3.5" aria-hidden />}
      {scanning ? "Scanning..." : "Upload QR image"}
      {fileInput}
    </button>
  );
}

// ─── CHANNEL CARD ─────────────────────────────────────────────────────────────
function ChannelCard({
  index,
  register,
  watch,
  setValue,
  errors,
  onRemove,
}: {
  index: number;
  register: UseFormRegister<FormValues>;
  watch: UseFormWatch<FormValues>;
  setValue: UseFormSetValue<FormValues>;
  errors: FieldErrors<FormValues>;
  onRemove: () => void;
}) {
  const id = useId();
  const channel = watch(`payment_channels.${index}.channel`);
  const accountNumber = watch(`payment_channels.${index}.account_number`);
  const qrData = watch(`payment_channels.${index}.qr_data`);
  const preset = getPreset(channel || "Other");
  const channelErrors = errors.payment_channels?.[index];

  // Saved channels start folded; a brand new, empty one starts open
  const [expanded, setExpanded] = useState(!accountNumber);
  const touch = { shouldDirty: true, shouldValidate: true } as const;

  return (
    <li className="overflow-hidden rounded-xl border border-zinc-200/70 bg-zinc-50/60">
      <div className="flex items-center gap-1 pr-1.5">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={`${id}-panel`}
          onClick={() => setExpanded((v) => !v)}
          className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 py-2 text-left", focus)}
        >
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-black"
            style={{ background: preset.bg, color: preset.color }}
            aria-hidden
          >
            {(channel || "?").charAt(0)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold leading-tight">{channel || "New channel"}</span>
            <span className="block truncate text-xs tabular-nums text-zinc-500">
              {accountNumber || "No account number yet"}
            </span>
          </span>
          <ChevronDown
            className={cn("size-4 shrink-0 text-zinc-400 transition-transform", expanded && "rotate-180")}
            aria-hidden
          />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${channel || "channel"}`}
          className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600", focus)}
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>

      {expanded && (
        <div id={`${id}-panel`} className="space-y-3 border-t border-zinc-200/70 bg-white p-3">
          <div className="space-y-1">
            <p id={`${id}-channel`} className="text-xs font-semibold text-zinc-700">Channel</p>
            <div role="group" aria-labelledby={`${id}-channel`} className="flex flex-wrap gap-1.5">
              {CHANNEL_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={channel === p.label}
                  onClick={() => setValue(`payment_channels.${index}.channel`, p.label, touch)}
                  className={cn("h-7 rounded-full border px-3 text-xs font-semibold transition-colors", focus,
                    channel !== p.label && "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50")}
                  style={channel === p.label ? { background: p.bg, color: p.color, borderColor: p.color + "55" } : undefined}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {channelErrors?.channel && (
              <p role="alert" className="text-[11px] font-semibold text-red-600">{channelErrors.channel.message}</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={<>Account number <span className="text-red-500">*</span></>} htmlFor={`${id}-number`} error={channelErrors?.account_number?.message}>
              <Input id={`${id}-number`} className={field} placeholder="e.g. 09123456789" {...register(`payment_channels.${index}.account_number`)} />
            </Field>
            <Field label="Account name" hint="(optional)" htmlFor={`${id}-name`}>
              <Input id={`${id}-name`} className={field} placeholder="e.g. Juan Dela Cruz" {...register(`payment_channels.${index}.account_name`)} />
            </Field>
          </div>

          <Field label="Instructions" hint="(optional)" htmlFor={`${id}-instructions`}>
            <Input id={`${id}-instructions`} className={field} placeholder="e.g. Include unit # in remarks" {...register(`payment_channels.${index}.instructions`)} />
          </Field>

          <div className="space-y-1">
            <p className="text-xs font-semibold text-zinc-700">QR code <span className="font-normal text-zinc-400">(optional)</span></p>
            <QrScanner
              current={qrData}
              onScanned={(data) => setValue(`payment_channels.${index}.qr_data`, data, { shouldDirty: true })}
              onRemoved={() => setValue(`payment_channels.${index}.qr_data`, "", { shouldDirty: true })}
            />
          </div>
        </div>
      )}
    </li>
  );
}

// ─── SETTINGS PAGE ────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const { user, login } = useAuth();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
    reset,
    watch,
    setValue,
    control,
  } = useForm<FormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || "",
      messenger: "",
      viber: "",
      payment_channels: [],
      allow_requests: true,
      reminder_email: "",
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: "payment_channels" });

  // Not `user` itself: it changes on every token refresh, which would reload the
  // form and throw away unsaved edits.
  const userId = user?.id;
  const userName = user?.name;

  useEffect(() => {
    if (userId) {
      api.get("/admin/profile")
        .then(({ data }) => {
          reset({
            name: userName,
            messenger: data.messenger || "",
            viber: data.viber || "",
            payment_channels: data.payment_channels || [],
            allow_requests: data.allow_requests ?? true,
            reminder_email: data.reminder_email || "",
          });
        })
        .catch(console.error);
    }
  }, [userId, userName, reset]);

  const onSubmit = async (data: FormValues) => {
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error("No user logged in.");

      await updateProfile(currentUser, { displayName: data.name });

      await api.put("/admin/profile", {
        messenger: data.messenger,
        viber: data.viber,
        payment_channels: data.payment_channels,
        allow_requests: data.allow_requests,
        reminder_email: data.reminder_email,
      });

      if (user) login(user.accessToken, { ...user, name: data.name });
      reset(data); // the saved values are the new baseline
      toast.success("Settings saved successfully");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save settings");
    }
  };

  const addChannel = () => {
    append({
      id: crypto.randomUUID(),
      channel: "GCash",
      account_number: "",
      account_name: "",
      qr_data: "",
      instructions: "",
    } as PaymentChannel);
  };

  const addButton = (
    <button
      type="button"
      onClick={addChannel}
      className={cn("flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs font-bold text-zinc-700 hover:bg-zinc-50", focus)}
    >
      <Plus className="size-3.5" aria-hidden /> Add
    </button>
  );

  return (
    <div className="mx-auto w-full max-w-2xl pb-6">
      <div className="mb-3">
        <h1 className="text-xl font-black leading-tight tracking-tight">Settings</h1>
        <p className="text-xs text-zinc-500">Your profile, how renters reach you, and how they pay.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
        <Section icon={User} tone="bg-zinc-100 text-zinc-700" title="Profile" description="Your name and contact links">
          <div className="space-y-3">
            <Field label="Full name" htmlFor="name" error={errors.name?.message}>
              <Input id="name" className={field} placeholder="Enter your name" autoComplete="name" {...register("name")} />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                htmlFor="messenger"
                label={<><MessageCircle className="size-3.5 text-[#0084FF]" aria-hidden /> Messenger</>}
              >
                <Input id="messenger" className={field} placeholder="m.me/username" {...register("messenger")} />
              </Field>
              <Field
                htmlFor="viber"
                label={<><Phone className="size-3.5 text-[#7360F2]" aria-hidden /> Viber</>}
              >
                <Input id="viber" className={field} placeholder="+639123456789" inputMode="tel" {...register("viber")} />
              </Field>
            </div>
            <p className="text-xs text-zinc-500">Renters see these links in their portal.</p>
          </div>
        </Section>

        <Section
          icon={CreditCard}
          tone="bg-emerald-50 text-emerald-600"
          title="Payment channels"
          description="Shown to renters under “How to pay”"
          action={fields.length > 0 ? addButton : undefined}
        >
          {fields.length === 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-zinc-200 px-3 py-3">
              <Inbox className="size-5 shrink-0 text-zinc-400" aria-hidden />
              <p className="min-w-0 flex-1 text-xs text-zinc-500">
                No channels yet. Add one so renters know where to send payment.
              </p>
              {addButton}
            </div>
          ) : (
            <ul className="space-y-2">
              {fields.map((field, index) => (
                <ChannelCard
                  key={field.id}
                  index={index}
                  register={register}
                  watch={watch}
                  setValue={setValue}
                  errors={errors}
                  onRemove={() => remove(index)}
                />
              ))}
            </ul>
          )}
        </Section>

        <Section
          icon={Bell}
          tone="bg-amber-50 text-amber-600"
          title="Email reminders"
          description="A daily email when bills or meter readings are due, or a reading looks wrong"
        >
          <Field label="Send reminders to" hint="(leave empty to turn off)" htmlFor="reminder_email" error={errors.reminder_email?.message}>
            <Input id="reminder_email" type="email" className={field} placeholder="you@example.com" autoComplete="email" {...register("reminder_email")} />
          </Field>
        </Section>

        <section className={cn(card, "flex items-center gap-3 p-4")}>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold tracking-tight">Renter requests</h2>
            <p id="allow-requests-desc" className="text-xs text-zinc-500">
              Let renters send maintenance, inquiry and payment requests from their portal.
            </p>
          </div>
          <label className="relative inline-flex shrink-0 cursor-pointer items-center">
            <input
              type="checkbox"
              role="switch"
              aria-label="Allow renter requests"
              aria-describedby="allow-requests-desc"
              className="peer sr-only"
              {...register("allow_requests")}
            />
            <span className="h-6 w-11 rounded-full bg-zinc-200 transition-colors peer-checked:bg-zinc-900 peer-focus-visible:ring-[3px] peer-focus-visible:ring-primary/50 after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-all after:content-[''] peer-checked:after:translate-x-5" />
          </label>
        </section>

        <div className="sticky bottom-0 -mx-1 flex items-center justify-end gap-3 bg-gradient-to-t from-background via-background to-transparent px-1 pb-1 pt-4">
          {isDirty && <p className="text-xs font-medium text-zinc-500">You have unsaved changes</p>}
          <Button type="submit" disabled={isSubmitting || !isDirty} className="h-9 rounded-lg px-4 text-sm font-bold">
            {isSubmitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
            {isSubmitting ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </form>
    </div>
  );
}
