import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { orbitchatService } from "@/services/orbitchat.service";
import type { OrbitChatSettingsForm } from "@/types/orbitchat";

const KEY = ["settings", "orbitchat"];

export function useOrbitChatSettings(enabled = true) {
  return useQuery({ queryKey: KEY, queryFn: () => orbitchatService.get(), enabled });
}

export function useSaveOrbitChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: OrbitChatSettingsForm) => orbitchatService.save(payload),
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      toast.success("Orbit chat settings saved");
    },
  });
}

export function useRemoveOrbitChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => orbitchatService.remove(),
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      toast.success("Orbit chat account removed");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Couldn't remove the account")),
  });
}

export function useTestOrbitChat() {
  return useMutation({
    mutationFn: (payload: Pick<OrbitChatSettingsForm, "email" | "password">) => orbitchatService.test(payload),
    onError: (e) => toast.error(apiErrorMessage(e, "Couldn't test the connection")),
  });
}

export function useOrbitChatSwitch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (on: boolean) => orbitchatService.setSwitch(on),
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      toast.success(data.is_enabled ? "Orbit chat leads on" : "Orbit chat leads off");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Couldn't change the setting")),
  });
}

export function useCheckOrbitChatNow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => orbitchatService.checkNow(),
    onSuccess: ({ result, settings }) => {
      qc.setQueryData(KEY, settings);
      if (result.status === "error") {
        toast.error(result.error || "Couldn't check Orbit chat");
        return;
      }
      void qc.invalidateQueries({ queryKey: ["leads"] });
      const made = result.created;
      toast.success(made ? `${made} new ${made === 1 ? "lead" : "leads"}` : "No new leads");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Couldn't check Orbit chat")),
  });
}
