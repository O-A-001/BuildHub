// Barrel-и домени «замимаҳо».
//
// Танҳо экспорти НОМДОР: бо `export * from "./X"` экспорти пешфарзи ҳар файл
// ба як номи `default` бархӯрд мекард.
//
// ЭЗОҲ: воридоти ҳамин barrel `./transport`-ро низ иҷро мекунад, ва он
// transport-и боркуниро ба реестри `CrmFileUploader` мебандад (ниг. эзоҳи он
// файл). Ҳамин боиси он мешавад, ки ҳар саҳифае, ки панелро истифода мебарад,
// боркуниро ҳам ба даст меорад.

export {
  CrmAttachmentPanel,
  CRM_ATTACHMENT_PERMISSIONS,
  crmAttachmentFilters,
  crmUploadTargetFrom,
  openCrmDownloadUrl,
  type CrmAttachmentPanelProps,
} from "./CrmAttachmentPanel";

export {
  CrmUnknownAttachmentTypeError,
  crmAttachmentUploadTransport,
  isCrmAttachmentType,
} from "./transport";
