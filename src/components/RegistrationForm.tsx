"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Camera,
  CheckCircle2,
  MailCheck,
  Trash2,
} from "lucide-react";
import { StudentAvatar } from "@/components/Avatar";
import type { TeamWithStats } from "@/types/domain";

const STEPS = [
  { id: 1, label: "Identity & Photo" },
  { id: 2, label: "Campus & Skills" },
  { id: 3, label: "FinTech & Role" },
  { id: 4, label: "Team & Submit" },
];

const FINTECH_INTERESTS = [
  "Payments & UPI",
  "InsurTech",
  "Digital Lending",
  "WealthTech",
  "RegTech & Compliance",
  "Embedded Finance",
  "AI in Finance",
  "Open Banking",
  "Fraud & Risk",
];

const PREFERRED_ROLES = [
  "Full-Stack Developer",
  "Backend Engineer",
  "Frontend / Mobile Engineer",
  "AI / ML & Data Engineer",
  "Product Manager",
  "UI/UX Designer",
  "FinTech / Business Analyst",
];

const EXPERIENCE_LEVELS = [
  "Beginner (0–1 yrs)",
  "Intermediate (1–2 yrs)",
  "Advanced (2+ yrs)",
  "Industry / Internship Experience",
];

const TECH_PRESETS = ["Python", "TypeScript", "React", "Next.js", "Node.js", "SQL", "Machine Learning", "Figma"];
const NON_TECH_PRESETS = ["Leadership", "Product Strategy", "Financial Modeling", "Pitching", "Market Research", "UI/UX Research"];

export function RegistrationForm({
  teams,
  initialTeamId = "",
}: {
  teams: TeamWithStats[];
  initialTeamId?: string;
}) {
  const [step, setStep] = useState(1);

  // Step 1
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");

  // Step 2
  const [collegeOrOrg, setCollegeOrOrg] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [skillsInput, setSkillsInput] = useState("");
  const [nonTechInput, setNonTechInput] = useState("");

  // Step 3
  const [fintechInterests, setFintechInterests] = useState<string[]>(["Payments & UPI"]);
  const [preferredRole, setPreferredRole] = useState("Full-Stack Developer");
  const [experienceLevel, setExperienceLevel] = useState("Intermediate (1–2 yrs)");
  const [projectInterests, setProjectInterests] = useState("");
  const [bio, setBio] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");

  // Step 4
  const [preferredTeamId, setPreferredTeamId] = useState(initialTeamId);
  const [applyTeamLeader, setApplyTeamLeader] = useState(false);
  const [leaderMotivation, setLeaderMotivation] = useState("");
  const [leaderExperience, setLeaderExperience] = useState("");
  const [leaderAvailability, setLeaderAvailability] = useState("8–10 hrs/week");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{
    email: string;
    verificationUrl: string;
    emailDriver: string;
  } | null>(null);

  function toggleTag(list: string[], setList: (v: string[]) => void, item: string) {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  }

  function appendPreset(current: string, setVal: (v: string) => void, item: string) {
    const items = current
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!items.includes(item)) {
      setVal([...items, item].join(", "));
    }
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (file.size > 2 * 1024 * 1024) {
      setError("Profile photo must be 2 MB or smaller.");
      return;
    }

    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append("photo", file);
      const res = await fetch("/api/uploads/photo", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not upload photo.");
      } else {
        setPhotoUrl(data.photoUrl);
      }
    } catch {
      setError("Network error while uploading photo.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  function validateStep(targetStep: number): boolean {
    setError(null);
    if (step === 1 && targetStep > 1) {
      if (fullName.trim().length < 2) {
        setError("Please enter your full name (at least 2 characters).");
        return false;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError("Please enter a valid email address.");
        return false;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return false;
      }
    }
    if (step === 2 && targetStep > 2) {
      if (!collegeOrOrg.trim()) {
        setError("Please enter your college or organization.");
        return false;
      }
    }
    if (step === 3 && targetStep > 3) {
      if (fintechInterests.length === 0) {
        setError("Select at least one FinTech / InsurTech interest.");
        return false;
      }
    }
    return true;
  }

  function goToStep(next: number) {
    if (next < step || validateStep(next)) {
      setStep(next);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (applyTeamLeader && leaderMotivation.trim().length < 15) {
      setError("Please enter at least 15 characters for your Team Leader motivation.");
      return;
    }

    setSubmitting(true);
    try {
      const skills = skillsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const nonTechnicalSkills = nonTechInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/students/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          password,
          phone: phone || null,
          photoUrl,
          trackOrDomain: fintechInterests[0] || "FinTech",
          collegeOrOrg: collegeOrOrg || null,
          city: city || null,
          state: stateName || null,
          skills,
          nonTechnicalSkills,
          fintechInterests,
          preferredRole,
          experienceLevel,
          projectInterests: projectInterests || null,
          bio: bio || null,
          linkedinUrl: linkedinUrl || null,
          githubUrl: githubUrl || null,
          preferredTeamId: preferredTeamId || null,
          applyTeamLeader,
          leaderMotivation: applyTeamLeader ? leaderMotivation : null,
          leaderExperience: applyTeamLeader ? leaderExperience : null,
          leaderAvailability: applyTeamLeader ? leaderAvailability : null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
        return;
      }

      setSuccessData({
        email: data.student.email,
        verificationUrl: data.verificationUrl,
        emailDriver: data.emailDriver,
      });
    } catch {
      setError("Network error while submitting registration.");
    } finally {
      setSubmitting(false);
    }
  }

  if (successData) {
    return (
      <div className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-start gap-4 sm:flex-row">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">
              Registration Submitted — Verify Your Email
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Your account for <strong>{successData.email}</strong> is created with status{" "}
              <span className="font-semibold text-amber-700">Pending Email Verification</span>.
              Verify your email to enter the Admin Approval Queue.
            </p>

            <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950">
              <div className="flex items-center gap-2 font-semibold">
                <MailCheck className="h-4 w-4 text-indigo-600" />
                {successData.emailDriver === "dev_inbox"
                  ? "Development Verification Inbox Active"
                  : "Verification Email Sent"}
              </div>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Link
                  href={(() => {
                    try {
                      const u = new URL(successData.verificationUrl);
                      return `${u.pathname}${u.search}`;
                    } catch {
                      return successData.verificationUrl;
                    }
                  })()}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Verify Email Now
                </Link>
                <Link
                  href={`/dev-inbox?email=${encodeURIComponent(successData.email)}`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Open Dev Inbox
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Progress Indicator */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const active = s.id === step;
            const done = s.id < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => goToStep(s.id)}
                className="flex flex-col items-start gap-1.5 text-left"
              >
                <div
                  className={`h-1.5 w-full rounded-full transition ${
                    done
                      ? "bg-teal-500"
                      : active
                      ? "bg-indigo-600"
                      : "bg-slate-200"
                  }`}
                />
                <span
                  className={`text-[11px] font-semibold leading-tight ${
                    active
                      ? "text-indigo-700"
                      : done
                      ? "text-teal-700"
                      : "text-slate-400"
                  }`}
                >
                  {s.id}. {s.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8"
      >
        {error && (
          <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                1. Identity & Profile Photo
              </h2>
              <p className="text-xs text-slate-500">
                Profile photo is optional (JPG, PNG, WEBP up to 2 MB).
              </p>
            </div>

            <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-5 sm:flex-row">
              <StudentAvatar
                name={fullName || "CFI Student"}
                photoUrl={photoUrl}
                size="xl"
              />
              <div className="flex-1 space-y-2 text-center sm:text-left">
                <div className="text-sm font-semibold text-slate-900">
                  Upload Profile Photo (Optional)
                </div>
                <p className="text-xs text-slate-500">
                  Displayed on directory cards, team rosters, and leader applications.
                </p>
                <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
                    <Camera className="h-3.5 w-3.5" />
                    {uploadingPhoto ? "Uploading..." : photoUrl ? "Change Photo" : "Choose Photo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                  </label>
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl(null)}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Ananya Sharma"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Password * (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create password"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Phone / WhatsApp (Optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                2. College, Location & Skills
              </h2>
              <p className="text-xs text-slate-500">
                Help teammates find you by campus, city, and skill set.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  College / Organization *
                </label>
                <input
                  type="text"
                  value={collegeOrOrg}
                  onChange={(e) => setCollegeOrOrg(e.target.value)}
                  placeholder="e.g., NIT Trichy"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Bengaluru"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  State
                </label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="e.g., Karnataka"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Technical Skills (comma-separated)
              </label>
              <input
                type="text"
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                placeholder="React, TypeScript, Python, PostgreSQL"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {TECH_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => appendPreset(skillsInput, setSkillsInput, p)}
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    + {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Non-Technical Skills (comma-separated)
              </label>
              <input
                type="text"
                value={nonTechInput}
                onChange={(e) => setNonTechInput(e.target.value)}
                placeholder="Leadership, Financial Modeling, Pitching"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-600 focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {NON_TECH_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => appendPreset(nonTechInput, setNonTechInput, p)}
                    className="rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    + {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                3. FinTech / InsurTech Interests & Role
              </h2>
              <p className="text-xs text-slate-500">
                Select your FinTech focus areas, preferred role, and experience level.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-700">
                FinTech / InsurTech Interests *
              </label>
              <div className="flex flex-wrap gap-2">
                {FINTECH_INTERESTS.map((item) => {
                  const active = fintechInterests.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        toggleTag(fintechInterests, setFintechInterests, item)
                      }
                      className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300"
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Preferred Role
                </label>
                <select
                  value={preferredRole}
                  onChange={(e) => setPreferredRole(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                >
                  {PREFERRED_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Experience Level
                </label>
                <select
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                >
                  {EXPERIENCE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Project Interests
              </label>
              <input
                type="text"
                value={projectInterests}
                onChange={(e) => setProjectInterests(e.target.value)}
                placeholder="e.g., Micro-insurance claims automation, UPI credit scoring"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Short Introduction
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell your future teammates what excites you about FinTech & what you want to build..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  LinkedIn Profile URL
                </label>
                <input
                  type="url"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  GitHub URL (Optional)
                </label>
                <input
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 4 */}
        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                4. Preferred Team & Team Leader Option
              </h2>
              <p className="text-xs text-slate-500">
                You may select only ONE preferred team among the {teams.length} Cohort 3 teams
                (8–10 students each).
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Preferred Team (Single Choice)
              </label>
              <select
                value={preferredTeamId}
                onChange={(e) => setPreferredTeamId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              >
                <option value="">No preference (Let Admin assign me)</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.code}) — {t.availableSeats} seats open ({t.memberCount}/
                    {t.maxCapacity})
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={applyTeamLeader}
                  onChange={(e) => setApplyTeamLeader(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-violet-600"
                />
                <div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Award className="h-4 w-4 text-violet-600" />
                    Apply to become a Team Leader
                  </span>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Any student can apply to lead a team. Admins review pitches after approval.
                  </p>
                </div>
              </label>

              {applyTeamLeader && (
                <div className="mt-4 space-y-3 border-t border-violet-200 pt-4">
                  <textarea
                    rows={3}
                    required={applyTeamLeader}
                    value={leaderMotivation}
                    onChange={(e) => setLeaderMotivation(e.target.value)}
                    placeholder="Why do you want to lead a Cohort 3 team? (min 15 chars)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={leaderExperience}
                      onChange={(e) => setLeaderExperience(e.target.value)}
                      placeholder="Prior leadership experience"
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={leaderAvailability}
                      onChange={(e) => setLeaderAvailability(e.target.value)}
                      placeholder="Weekly availability"
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => goToStep(step - 1)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
          ) : (
            <span className="text-center text-xs text-slate-500 sm:text-left">
              Already registered?{" "}
              <Link href="/login" className="font-semibold text-indigo-600 hover:underline">
                Sign in
              </Link>
            </span>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => goToStep(step + 1)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:from-indigo-700 hover:to-blue-700"
            >
              Continue <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-violet-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Complete Registration"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
