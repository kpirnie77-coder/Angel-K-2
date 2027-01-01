"use client";

import { ActionForm, CheckboxField, type ActionState } from "@/components/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { BLOG_CATEGORIES } from "@/data/taxonomy";

type Act = (s: ActionState, fd: FormData) => Promise<ActionState>;

function CategorySelect({ id, name, value, describedBy, invalid }: { id: string; name: string; value: string; describedBy?: string; invalid: boolean }) {
  return (
    <Select id={id} name={name} required aria-describedby={describedBy} aria-invalid={invalid} defaultValue={value} key={value}>
      <option value="">Choose…</option>
      {BLOG_CATEGORIES.map((c) => (
        <option key={c.slug} value={c.slug}>
          {c.name}
        </option>
      ))}
    </Select>
  );
}

export function AddTopicForm({ action }: { action: Act }) {
  return (
    <ActionForm action={action} submitLabel="Add to queue" pendingLabel="Adding…" labels={{ topicTitle: "Topic", topicCategory: "Category", topicPriority: "Priority" }}>
      {({ errors, values }) => (
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="topicTitle" label="Topic" required hint="What the article should cover, e.g. “Idaho's new rules for small claims filings”." error={errors.topicTitle} className="md:col-span-2">
            {(d, i) => <Input id="topicTitle" name="topicTitle" required autoComplete="off" aria-describedby={d} aria-invalid={i} defaultValue={values.topicTitle ?? ""} key={values.topicTitle} />}
          </Field>
          <Field id="topicAngle" label="Angle (optional)" hint="Who it's for or what to emphasize." className="md:col-span-2">
            {(d) => <Input id="topicAngle" name="topicAngle" autoComplete="off" aria-describedby={d} defaultValue={values.topicAngle ?? ""} key={values.topicAngle} />}
          </Field>
          <Field id="topicCategory" label="Category (optional)" hint="Leave blank to let the writer choose." error={errors.topicCategory}>
            {(d, i) => (
              <Select id="topicCategory" name="topicCategory" aria-describedby={d} aria-invalid={i} defaultValue={values.topicCategory ?? ""} key={values.topicCategory}>
                <option value="">Writer chooses</option>
                {BLOG_CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id="topicPriority" label="Priority" hint="0–10. Higher is written first." error={errors.topicPriority}>
            {(d, i) => <Input id="topicPriority" name="topicPriority" type="number" min={0} max={10} inputMode="numeric" aria-describedby={d} aria-invalid={i} defaultValue={values.topicPriority ?? "5"} key={values.topicPriority} />}
          </Field>
        </div>
      )}
    </ActionForm>
  );
}

export function NewPostForm({ action }: { action: Act }) {
  return (
    <ActionForm action={action} submitLabel="Create draft" pendingLabel="Creating…" labels={{ newTitle: "Headline", newCategory: "Category" }}>
      {({ errors, values }) => (
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="newTitle" label="Headline" required error={errors.newTitle}>
            {(d, i) => <Input id="newTitle" name="newTitle" required autoComplete="off" aria-describedby={d} aria-invalid={i} defaultValue={values.newTitle ?? ""} key={values.newTitle} />}
          </Field>
          <Field id="newCategory" label="Category" required error={errors.newCategory}>
            {(d, i) => <CategorySelect id="newCategory" name="newCategory" value={values.newCategory ?? ""} describedBy={d} invalid={i} />}
          </Field>
        </div>
      )}
    </ActionForm>
  );
}

export type PostFormValues = {
  title: string;
  dek: string;
  category: string;
  bodyMdx: string;
  sources: string;
  seoDescription: string;
  heroImageUrl: string;
  authorName: string;
  reviewerName: string;
  reviewerTitle: string;
  reviewerIsAttorney: boolean;
};

export function EditPostForm({ action, initial }: { action: Act; initial: PostFormValues }) {
  return (
    <ActionForm
      action={action}
      submitLabel="Save changes"
      pendingLabel="Saving and re-checking…"
      labels={{ title: "Headline", category: "Category", sources: "Sources", seoDescription: "Search description", heroImageUrl: "Featured image", authorName: "Byline", reviewerName: "Reviewer" }}
    >
      {({ errors, values }) => {
        const v = (k: keyof PostFormValues) => (values[k] as string | undefined) ?? (initial[k] as string);
        return (
          <div className="space-y-5">
            <Field id="title" label="Headline" required error={errors.title}>
              {(d, i) => <Input id="title" name="title" required autoComplete="off" aria-describedby={d} aria-invalid={i} defaultValue={v("title")} key={`t${values.title}`} />}
            </Field>
            <Field id="dek" label="Summary" hint="One or two sentences shown under the headline and in lists.">
              {(d) => <Textarea id="dek" name="dek" rows={2} aria-describedby={d} defaultValue={v("dek")} key={`d${values.dek}`} />}
            </Field>
            <Field id="category" label="Category" required error={errors.category}>
              {(d, i) => <CategorySelect id="category" name="category" value={v("category")} describedBy={d} invalid={i} />}
            </Field>
            <Field
              id="bodyMdx"
              label="Article (Markdown)"
              hint='900–1,400 words. Sections start with "## ". Link to 2–3 directory pages like [Boise family lawyers](/family-law/boise). No HTML. The Sources list and disclaimer are added automatically.'
            >
              {(d) => <Textarea id="bodyMdx" name="bodyMdx" rows={28} spellCheck aria-describedby={d} className="font-mono text-sm" defaultValue={v("bodyMdx")} key={`b${values.bodyMdx?.length}`} />}
            </Field>
            <Field id="sources" label="Sources" hint="4–8 sources, one per line: Title | https://address | Publisher. Approved domains only." error={errors.sources}>
              {(d, i) => <Textarea id="sources" name="sources" rows={8} aria-describedby={d} aria-invalid={i} className="font-mono text-sm" defaultValue={v("sources")} key={`s${values.sources}`} />}
            </Field>
            <Field id="citationsChecked" label="Citations you checked (optional)" hint="If a check says a bill, statute, case or docket wasn't found in a source, and you've confirmed it yourself, list it here, one per line, exactly as written in the article.">
              {(d) => <Textarea id="citationsChecked" name="citationsChecked" rows={3} aria-describedby={d} defaultValue={values.citationsChecked ?? ""} key={`c${values.citationsChecked}`} />}
            </Field>
            <Field id="seoDescription" label="Search description" hint="150–160 characters for search results. Leave blank to use the summary." error={errors.seoDescription}>
              {(d, i) => <Textarea id="seoDescription" name="seoDescription" rows={2} aria-describedby={d} aria-invalid={i} defaultValue={v("seoDescription")} key={`e${values.seoDescription}`} />}
            </Field>
            <Field id="heroImageUrl" label="Featured image" hint="Optional. A path on this site like /blog/my-image.jpg, or an https address. Shown at the top of the article and when it's shared." error={errors.heroImageUrl}>
              {(d, i) => <Input id="heroImageUrl" name="heroImageUrl" autoComplete="off" aria-describedby={d} aria-invalid={i} defaultValue={v("heroImageUrl")} key={`h${values.heroImageUrl}`} />}
            </Field>
            <Field id="authorName" label="Byline" hint="The author name shown on the article, in its search data and in the feed. Leave blank for IdahoLegal.org editorial team." error={errors.authorName}>
              {(d, i) => <Input id="authorName" name="authorName" autoComplete="off" aria-describedby={d} aria-invalid={i} defaultValue={v("authorName")} key={`a${values.authorName}`} />}
            </Field>
            <fieldset className="space-y-4 rounded-lg border border-border p-4">
              <legend className="px-1 font-semibold">Reviewer credited on the article</legend>
              <Field id="reviewerName" label="Reviewer's name" error={errors.reviewerName}>
                {(d, i) => <Input id="reviewerName" name="reviewerName" autoComplete="off" aria-describedby={d} aria-invalid={i} defaultValue={v("reviewerName")} key={`r${values.reviewerName}`} />}
              </Field>
              <Field id="reviewerTitle" label="Credential shown with the name" hint="e.g. “Attorney licensed in Idaho” or “Editor”.">
                {(d) => <Input id="reviewerTitle" name="reviewerTitle" autoComplete="off" aria-describedby={d} defaultValue={v("reviewerTitle")} key={`rt${values.reviewerTitle}`} />}
              </Field>
              <CheckboxField id="reviewerIsAttorney" name="reviewerIsAttorney" label="The reviewer is an attorney licensed in Idaho and reviewed this article" defaultChecked={values.reviewerIsAttorney ? values.reviewerIsAttorney === "on" : initial.reviewerIsAttorney} />
            </fieldset>
          </div>
        );
      }}
    </ActionForm>
  );
}

export function ApproveForm({ action, canApprove }: { action: Act; canApprove: boolean }) {
  return (
    <ActionForm action={action} submitLabel={canApprove ? "Approve and publish" : "Approve (checks must pass first)"} pendingLabel="Approving…" labels={{ publishAt: "Publish at", confirmReviewed: "Confirmation", checks: "Checks" }}>
      {({ errors, values }) => (
        <div className="space-y-4">
          <Field id="publishAt" label="Publish at (optional)" hint="Mountain time. Leave blank to publish now." error={errors.publishAt}>
            {(d, i) => <Input id="publishAt" name="publishAt" type="datetime-local" aria-describedby={d} aria-invalid={i} defaultValue={values.publishAt ?? ""} key={values.publishAt} className="max-w-xs" />}
          </Field>
          <CheckboxField id="confirmReviewed" name="confirmReviewed" label="I read the whole article and checked its claims against the listed sources." error={errors.confirmReviewed} />
        </div>
      )}
    </ActionForm>
  );
}

export function RejectForm({ action }: { action: Act }) {
  return (
    <ActionForm action={action} submitLabel="Reject" pendingLabel="Rejecting…" labels={{ reason: "Reason" }}>
      {({ errors, values }) => (
        <Field id="reason" label="Reason" required hint="Kept with the post for the record." error={errors.reason}>
          {(d, i) => <Textarea id="reason" name="reason" required rows={3} aria-describedby={d} aria-invalid={i} defaultValue={values.reason ?? ""} key={values.reason} />}
        </Field>
      )}
    </ActionForm>
  );
}
