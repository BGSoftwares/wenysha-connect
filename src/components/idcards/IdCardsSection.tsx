import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Download, History, Printer, Search, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { api, getErrorMessage } from "@/lib/api";
import { exportStudentIdCardsPdf, initialsOf, type IdCardStudent } from "@/lib/idCardPdf";
import { fileToCardPhoto } from "@/lib/idPhoto";
import { idCardsService, type IdCardRow, type IdCardStatus } from "@/services/idCards";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import CameraCapture from "@/components/idcards/CameraCapture";
import IdCardLogPanel from "@/components/idcards/IdCardLogPanel";
import { LoadingState } from "@/components/ui/states";

type ClassOption = { id: number; name: string };
type Paged<T> = T[] | { results?: T[] };

const STATUS_LABEL: Record<IdCardStatus, string> = { pending: "Not issued", issued: "Issued", revoked: "Withdrawn" };
const STATUS_STYLE: Record<IdCardStatus, string> = {
  pending: "bg-muted text-muted-foreground",
  issued: "bg-primary/10 text-primary",
  revoked: "bg-destructive/10 text-destructive",
};

const selectClass = "h-10 rounded-md border border-input bg-background px-3 text-sm";

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("The photo could not be read."));
    reader.readAsDataURL(blob);
  });
}

/** Loads a learner's stored photo through the signed-in connection (the photo is never public). */
function PhotoThumb({ row }: { row: IdCardRow }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!row.has_photo) {
      setUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    idCardsService.photoBlob(row.student).then((blob) => {
      if (cancelled) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => { if (!cancelled) setUrl(null); });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [row.student, row.has_photo, row.photo_updated_at]);

  return (
    <div className="flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted font-heading text-lg font-bold text-primary">
      {url ? <img src={url} alt={`Photo of ${row.name}`} className="h-full w-full object-cover" /> : initialsOf(row.name)}
    </div>
  );
}

type ReasonRequest = { row: IdCardRow; kind: "reissue" | "revoke" };

interface IdCardsSectionProps {
  isAdmin: boolean;
  /** Learners and parents: see the card and download it, but never change it. */
  readOnly?: boolean;
  /** Opens the list already filtered (the admin directory uses this to jump to one learner). */
  initialSearch?: string;
  /** Parents: show just the child currently selected in the portal. */
  onlyStudent?: number;
}

const IdCardsSection = ({ isAdmin, readOnly = false, initialSearch = "", onlyStudent }: IdCardsSectionProps) => {
  const client = useQueryClient();
  const [view, setView] = useState<"cards" | "log">("cards");
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState(initialSearch);
  const [camera, setCamera] = useState<IdCardRow | null>(null);
  const [reason, setReason] = useState<ReasonRequest | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [printing, setPrinting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadFor = useRef<IdCardRow | null>(null);

  const { data: classes = [] } = useQuery({
    queryKey: ["id-card-classes"],
    enabled: isAdmin && !readOnly,
    queryFn: async () => {
      const response = await api.get<Paged<ClassOption>>("/school/classes/");
      return Array.isArray(response) ? response : response.results ?? [];
    },
  });

  const filters = { class: classId, status, search: search.trim() };
  const { data: allRows = [], isLoading, error } = useQuery({
    queryKey: ["id-cards", filters],
    queryFn: () => idCardsService.list(filters),
  });
  const rows = useMemo(() => (onlyStudent ? allRows.filter((row) => row.student === onlyStudent) : allRows), [allRows, onlyStudent]);

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ["id-cards"] });
    void client.invalidateQueries({ queryKey: ["id-card-logs"] });
  };

  const upload = useMutation({
    mutationFn: ({ row, photo }: { row: IdCardRow; photo: Blob }) => idCardsService.uploadPhoto(row.student, photo),
    onSuccess: (_data, { row }) => { toast.success(`Photo saved for ${row.name}`); refresh(); },
    onError: (cause) => toast.error(getErrorMessage(cause)),
  });
  const removePhoto = useMutation({
    mutationFn: (row: IdCardRow) => idCardsService.removePhoto(row.student),
    onSuccess: (_data, row) => { toast.success(`Photo removed for ${row.name}`); refresh(); },
    onError: (cause) => toast.error(getErrorMessage(cause)),
  });
  const issue = useMutation({
    mutationFn: ({ row, why }: { row: IdCardRow; why?: string }) => idCardsService.issue(row.student, why),
    onSuccess: (_data, { row }) => { toast.success(`ID card issued for ${row.name}`); setReason(null); setReasonText(""); refresh(); },
    onError: (cause) => toast.error(getErrorMessage(cause)),
  });
  const revoke = useMutation({
    mutationFn: ({ row, why }: { row: IdCardRow; why: string }) => idCardsService.revoke(row.student, why),
    onSuccess: (_data, { row }) => { toast.success(`ID card withdrawn for ${row.name}`); setReason(null); setReasonText(""); refresh(); },
    onError: (cause) => toast.error(getErrorMessage(cause)),
  });

  const counts = useMemo(() => ({
    issued: rows.filter((row) => row.status === "issued").length,
    withoutPhoto: rows.filter((row) => !row.has_photo).length,
  }), [rows]);

  const chooseFile = async (file: File | undefined) => {
    const row = uploadFor.current;
    if (!file || !row) return;
    try {
      upload.mutate({ row, photo: await fileToCardPhoto(file) });
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "That photo could not be read.");
    }
  };

  const print = async (list: IdCardRow[], fileName: string) => {
    if (!list.length) { toast.error("There are no issued cards to print."); return; }
    setPrinting(true);
    try {
      const students: IdCardStudent[] = [];
      for (let start = 0; start < list.length; start += 4) {
        const batch = await Promise.all(list.slice(start, start + 4).map(async (row) => {
          let photo: string | null = null;
          if (row.has_photo) {
            try { photo = await blobToDataUrl(await idCardsService.photoBlob(row.student)); } catch { photo = null; }
          }
          return { student_id: row.student_id, name: row.name, class_name: row.class_name, gender: row.gender, photo };
        }));
        students.push(...batch);
      }
      await exportStudentIdCardsPdf(students, fileName);
    } catch (cause) {
      toast.error(getErrorMessage(cause));
    } finally {
      setPrinting(false);
    }
  };

  const submitReason = () => {
    if (!reason) return;
    const why = reasonText.trim();
    if (!why) { toast.error("Please give a reason."); return; }
    if (reason.kind === "reissue") issue.mutate({ row: reason.row, why });
    else revoke.mutate({ row: reason.row, why });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-heading text-xl font-bold">Student ID cards</h2>
          <p className="text-sm text-muted-foreground">
            {readOnly
              ? "Your school ID card. Once the school has issued it you can download and print it here."
              : isAdmin
              ? "Every learner's card. Photos are taken by each class teacher; you can withdraw or reissue a card and see every change."
              : "Take or upload each learner's photo, then issue the card. The photo is printed on it."}
          </p>
        </div>
        {isAdmin && !readOnly && (
          <div className="inline-flex rounded-lg border border-border p-1 text-sm" role="tablist" aria-label="ID card views">
            <button type="button" role="tab" aria-selected={view === "cards"} onClick={() => setView("cards")} className={`rounded-md px-3 py-1.5 ${view === "cards" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>Cards</button>
            <button type="button" role="tab" aria-selected={view === "log"} onClick={() => setView("log")} className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 ${view === "log" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}><History className="h-4 w-4" />Change log</button>
          </div>
        )}
      </div>

      {view === "log" && isAdmin && !readOnly ? <IdCardLogPanel /> : (
        <>
          {!readOnly && <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or student number" className="pl-9" aria-label="Search learners" />
            </div>
            {isAdmin && (
              <select value={classId} onChange={(event) => setClassId(event.target.value)} className={selectClass} aria-label="Class">
                <option value="">All classes</option>
                {classes.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            )}
            <select value={status} onChange={(event) => setStatus(event.target.value)} className={selectClass} aria-label="Card status">
              <option value="">Any status</option>
              <option value="pending">Not issued</option>
              <option value="issued">Issued</option>
              <option value="revoked">Withdrawn</option>
            </select>
            <Button type="button" variant="outline" disabled={printing} onClick={() => void print(rows.filter((row) => row.status === "issued"), "issued-id-cards.pdf")}>
              <Printer className="mr-2 h-4 w-4" />{printing ? "Preparing…" : `Print issued (${counts.issued})`}
            </Button>
          </div>}

          {!readOnly && !isLoading && rows.length > 0 && (
            <p className="text-sm text-muted-foreground">{rows.length} learners · {counts.issued} issued · {counts.withoutPhoto} without a photo</p>
          )}
          {isLoading && <LoadingState label="Loading learners…" />}
          {error && <p role="alert" className="text-sm text-destructive">{getErrorMessage(error)}</p>}
          {!isLoading && !error && rows.length === 0 && (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              {readOnly ? "No ID card is linked to this account yet. Ask the school office to link your learner record." : isAdmin ? "No learners match these filters." : "No learners found. Only the class teacher of a class can make its ID cards."}
            </p>
          )}

          <ul className="space-y-3">
            {rows.map((row) => (
              <li key={row.student} className="flex gap-3 rounded-xl border border-border bg-card p-3 sm:items-center">
                <PhotoThumb row={row} />
                <div className="min-w-0 flex-1 space-y-2">
                  <div>
                    <p className="break-words font-semibold text-foreground">{row.name}</p>
                    <p className="break-words text-xs text-muted-foreground">{row.class_name} · {row.student_id}</p>
                    <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[row.status]}`}>
                      {STATUS_LABEL[row.status]}{row.reissue_count ? ` · reissued ${row.reissue_count}×` : ""}
                    </span>
                  </div>
                  <p className="break-words text-xs text-muted-foreground">
                    {row.has_account ? `Account: ${row.account_username}${row.account_email ? ` (${row.account_email})` : ""}` : "No login account linked"}
                    {row.guardians.length > 0 && ` · Guardian: ${row.guardians.join(", ")}`}
                  </p>
                  {readOnly ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {row.status === "issued" ? (
                        <Button type="button" size="sm" disabled={printing} onClick={() => void print([row], `id-card-${row.student_id}.pdf`)}><Download className="mr-1.5 h-4 w-4" />{printing ? "Preparing…" : "Download ID card"}</Button>
                      ) : (
                        <p className="text-xs text-muted-foreground">{row.status === "revoked" ? "This card was withdrawn. Contact the school office." : row.has_photo ? "Photo added. The class teacher will issue the card." : "Waiting for the class teacher to take your photo."}</p>
                      )}
                    </div>
                  ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => setCamera(row)}><Camera className="mr-1.5 h-4 w-4" />{row.has_photo ? "Retake" : "Take photo"}</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => { uploadFor.current = row; fileRef.current?.click(); }}><Upload className="mr-1.5 h-4 w-4" />Upload</Button>
                    {row.has_photo && (
                      <Button type="button" size="sm" variant="ghost" aria-label={`Remove photo of ${row.name}`} onClick={() => { if (window.confirm(`Remove the photo of ${row.name}?`)) removePhoto.mutate(row); }}><Trash2 className="h-4 w-4" /></Button>
                    )}
                    {row.status === "pending" && (
                      <Button type="button" size="sm" disabled={!row.has_photo || issue.isPending} title={row.has_photo ? undefined : "Add a photo first"} onClick={() => issue.mutate({ row })}>Issue card</Button>
                    )}
                    {row.status !== "pending" && (
                      <Button type="button" size="sm" variant="outline" disabled={!row.has_photo} onClick={() => { setReason({ row, kind: "reissue" }); setReasonText(""); }}>Reissue</Button>
                    )}
                    {isAdmin && row.status === "issued" && (
                      <Button type="button" size="sm" variant="outline" className="text-destructive" onClick={() => { setReason({ row, kind: "revoke" }); setReasonText(""); }}>Withdraw</Button>
                    )}
                    {row.status === "issued" && (
                      <Button type="button" size="sm" variant="ghost" disabled={printing} onClick={() => void print([row], `id-card-${row.student_id}.pdf`)}><Printer className="mr-1.5 h-4 w-4" />Print</Button>
                    )}
                  </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(event) => { void chooseFile(event.target.files?.[0]); event.target.value = ""; }} />

      {camera && (
        <CameraCapture
          open
          onOpenChange={(open) => { if (!open) setCamera(null); }}
          learnerName={camera.name}
          onPhoto={async (photo) => { await upload.mutateAsync({ row: camera, photo }); }}
        />
      )}

      <Dialog open={Boolean(reason)} onOpenChange={(open) => { if (!open) setReason(null); }}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>{reason?.kind === "revoke" ? "Withdraw this card" : "Issue a replacement card"}</DialogTitle>
            <DialogDescription>
              {reason?.row.name}. {reason?.kind === "revoke" ? "Say why (lost, stolen, left the school). This goes in the change log." : "Say why a replacement is needed (lost, damaged, new photo). This goes in the change log."}
            </DialogDescription>
          </DialogHeader>
          <Input value={reasonText} onChange={(event) => setReasonText(event.target.value)} placeholder="Reason" aria-label="Reason" maxLength={400} autoFocus />
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setReason(null)}>Cancel</Button>
            <Button type="button" onClick={submitReason} disabled={issue.isPending || revoke.isPending}>{reason?.kind === "revoke" ? "Withdraw card" : "Issue replacement"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default IdCardsSection;
