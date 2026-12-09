<template>
  <div class="page2 doc-detail">
    <PageHeader v-if="doc" :title="doc.file_name">
      <template #breadcrumb>
        <router-link v-if="route.query.from === 'contracts'" :to="href('/documents')">{{ l.documents.detail.contracts }}</router-link>
        <router-link v-else-if="route.query.from === 'calendar'" :to="href('/dashboard')">{{ l.documents.detail.calendar }}</router-link>
        <router-link v-else :to="href('/documents')">{{ l.search.documents }}</router-link>
        <span class="sep">/</span>
        <span>{{ doc.file_name }}</span>
      </template>
      <template #actions>
        <div class="doc-detail-actions">
<!--          <StatusBadge :status="doc.processing_status"/>-->
<!--          <button v-if="!props.docId" class="rbtn rbtn&#45;&#45;ghost" type="button" @click="$router.back()">-->
<!--            <n-icon :component="ArrowBackOutline" class="btn-icon"/>-->
<!--            חזרה-->
<!--          </button>-->
          <router-link v-if="isInvoiceDocument" class="rbtn rbtn--ghost" :to="{path: '/quotes/new', query: {docId: doc.id}}">
            <n-icon :component="DocumentOutline" class="btn-icon"/>
            {{ l.documents.detail.quote }}
          </router-link>
          <button
              :class="{ 'rbtn--loading': extracting }"
              :disabled="extracting"
              class="rbtn rbtn--ghost"
              type="button"
              @click="openExtractModal"
          >
            <n-icon :component="FlashOutline" class="btn-icon"/>
            {{ l.documents.extractAi }}
          </button>
          <button
              :class="{ 'rbtn--loading': downloading }"
              :disabled="downloading"
              class="rbtn rbtn--ghost"
              type="button"
              @click="openDownload"
          >
            <n-icon :component="DownloadOutline" class="btn-icon"/>
            {{ l.common.download }}
          </button>
          <button
              :class="{ 'rbtn--loading': deleting }"
              :disabled="deleting"
              class="rbtn rbtn--danger"
              type="button"
              @click="deleteDoc"
          >
            <n-icon :component="TrashOutline" class="btn-icon"/>
            {{ l.common.delete }}
          </button>
        </div>
      </template>
    </PageHeader>

    <n-alert v-if="doc?.error_message" class="mb-4" :title="l.documents.detail.processError" type="error">
      {{ doc.error_message }}
    </n-alert>

    <n-alert
      v-if="showMissingFieldsBanner"
      class="mb-4"
      :title="l.documents.detail.missingReminderTitle"
      type="warning"
    >
      <div>{{ t("documents.detail.missingReminderBody", {field: missingExpiryLabel}) }}</div>
      <n-button size="small" type="primary" style="margin-top:10px" @click="showMissingFieldsModal = true">
        {{ l.documents.detail.fillMissing }}
      </n-button>
    </n-alert>

    <MissingFieldsModal
      v-if="doc"
      v-model:show="showMissingFieldsModal"
      :document-id="String(doc.id)"
      :file-name="doc.file_name"
      :missing="missingFieldsList"
      :initial-values="missingFieldInitials"
      @saved="onMissingFieldsSaved"
    />

    <section v-if="linkedContracts.length" class="linked-contracts">
      <ContractCard
        v-for="contract in linkedContracts"
        :key="contract.id"
        :bulk-mode="false"
        :kind="contractKind(contract)"
        :reminders="remindersForContract(contract.id)"
        :row="contract"
        :selected="false"
        :sending-reminder="sendingReminderId"
        :show-actions="true"
        :show-template-actions="false"
        @delete="deleteLinkedContract"
        @delete-reminder="deleteLinkedReminder"
        @dismiss-reminder="dismissLinkedReminder"
        @edit="editLinkedContract"
        @open-document="openContractDocument"
        @preview-reminder="openReminderPreview"
        @send-reminder="sendLinkedReminder"
      />
    </section>

    <div v-if="notFound && !loading" class="preview-empty preview-empty--error" style="margin-top: 24px">{{ l.documents.detail.notFound }}</div>

    <div v-if="doc" class="doc-detail__grid">
      <!-- ── Left column: preview ───────────────────────────────────── -->
      <aside class="doc-detail__left">
        <div class="preview-card">
          <div class="preview-card__head">
            <span class="preview-card__title">{{ l.documents.detail.preview }}</span>
            <n-tag v-if="doc.mime_type" :bordered="false" size="small">{{ doc.mime_type }}</n-tag>
          </div>
          <div :class="{ 'preview-card__body--sheet': isSpreadsheet }" class="preview-card__body">
            <iframe
              v-if="previewUrl && isPdf"
              :src="previewUrl"
              class="preview-frame"
              type="application/pdf"
            />
            <img v-else-if="previewUrl && isImage" :src="previewUrl" :alt="doc.file_name" class="preview-img" />
            <div v-else-if="isSpreadsheet && xlsxPreviewSheets.length" class="xlsx-preview">
              <section v-for="sheet in xlsxPreviewSheets" :key="sheet.name" class="xlsx-sheet">
                <div class="xlsx-sheet__name">{{ sheet.name }}</div>
                <div class="xlsx-table-wrap">
                  <table class="xlsx-table">
                    <tbody>
                      <tr v-for="(row, rowIndex) in sheet.rows" :key="rowIndex">
                        <td v-for="(cell, cellIndex) in row" :key="cellIndex">{{ cell || " " }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
            <div v-else-if="previewError" class="preview-empty preview-empty--error">{{ previewError }}</div>
            <div v-else-if="!previewUrl && !isSpreadsheet" class="preview-empty">
              <n-spin size="small" />
              <span class="mt-2">{{ l.documents.detail.loadingPreview }}</span>
            </div>
            <div v-else-if="isSpreadsheet" class="preview-empty">
              <span>{{ l.documents.detail.noSheetPreview }}</span>
            </div>
            <div v-else class="preview-empty">
              <span>{{ l.documents.detail.noPreview }}</span>
              <button class="rbtn rbtn--ghost mt-3" type="button" @click="openExternal">
                <n-icon :component="OpenOutline" class="btn-icon"/>
                {{ l.documents.detail.openExternal }}
              </button>
            </div>
          </div>
        </div>

        <!-- File metadata under preview (admin only) -->
        <div v-if="authStore.user?.role === 'admin'" class="meta-card">
          <div class="meta-card__title">{{ l.documents.detail.fileDetails }}</div>
          <div class="meta-grid">
            <div class="meta-row"><span class="meta-row__label">{{ l.documents.detail.fileType }}</span><span class="meta-row__value">{{ doc.mime_type }}</span></div>
            <div class="meta-row"><span class="meta-row__label">{{ l.documents.detail.fileSize }}</span><span class="meta-row__value">{{ formatSize(doc.file_size_bytes) }}</span></div>
            <div class="meta-row"><span class="meta-row__label">{{ l.documents.detail.imported }}</span><span class="meta-row__value">{{ formatDate(doc.import_date) }}</span></div>
            <div v-if="doc.page_count" class="meta-row"><span class="meta-row__label">{{ l.documents.detail.pages }}</span><span class="meta-row__value">{{ doc.page_count }}</span></div>
            <div v-if="documentTypeDisplay" class="meta-row"><span class="meta-row__label">{{ l.documents.detail.docType }}</span><span class="meta-row__value">{{ documentTypeDisplay }}</span></div>
          </div>
        </div>
      </aside>

      <!-- ── Right column: data ─────────────────────────────────────── -->
      <section class="doc-detail__right">
        <div v-if="showContractSidePanel" class="data-card contract-side-card">
          <div class="data-card__head">
            <div>
              <span class="data-card__title">{{ l.documents.detail.newInspection }}</span>
              <div class="contract-side-card__sub">
                {{ activeLinkedContract?.client_name || activeLinkedContract?.counterparty || l.documents.detail.noClient }}
              </div>
            </div>
            <div class="data-card__head-actions">
              <button
                  :class="{ 'btn--loading': savingContractSide }"
                  :disabled="savingContractSide"
                  class="btn btn--primary btn--xs"
                  type="button"
                  @click="saveContractSidePanel"
              >
                {{ l.common.save }}
              </button>
              <button class="btn btn--ghost btn--xs" type="button" @click="openLinkedContract">
                {{ l.documents.detail.openInspection }}
              </button>
            </div>
          </div>
          <div class="data-card__body">
            <n-form class="contract-side-form" label-placement="top" size="small">
              <n-grid :cols="2" :x-gap="10" :y-gap="2" responsive="screen">
                <n-gi>
                  <n-form-item :label="l.documents.detail.reportNumber">
                    <n-input v-model:value="contractSideForm.contract_number" :placeholder="l.documents.detail.reportNumber"/>
                  </n-form-item>
                </n-gi>
                <n-gi>
                  <n-form-item :label="l.documents.detail.client">
                    <n-input v-model:value="contractSideForm.client_name" :placeholder="l.documents.detail.clientName"/>
                  </n-form-item>
                </n-gi>
                <n-gi>
                  <n-form-item :label="l.documents.detail.inspectionDate">
                    <n-input v-model:value="contractSideForm.start_date" placeholder="YYYY-MM-DD"/>
                  </n-form-item>
                </n-gi>
                <n-gi>
                  <n-form-item :label="l.documents.detail.validUntil">
                    <n-input v-model:value="contractSideForm.expiry_date" placeholder="YYYY-MM-DD"/>
                  </n-form-item>
                </n-gi>
                <n-gi>
                  <n-form-item :label="l.documents.detail.contact">
                    <n-input v-model:value="contractSideForm.contact_person"/>
                  </n-form-item>
                </n-gi>
                <n-gi>
                  <n-form-item :label="l.documents.detail.phone">
                    <n-input v-model:value="contractSideForm.contact_phone"/>
                  </n-form-item>
                </n-gi>
                <n-gi>
                  <n-form-item :label="l.documents.detail.email">
                    <n-input v-model:value="contractSideForm.contact_email" dir="ltr" class="email-ltr"/>
                  </n-form-item>
                </n-gi>
                <n-gi>
                  <n-form-item :label="l.documents.detail.address">
                    <n-input v-model:value="contractSideForm.client_address"/>
                  </n-form-item>
                </n-gi>
              </n-grid>

              <div class="contract-side-section">
                <div class="contract-side-section__title">{{ l.documents.detail.inspectedEquipment }}</div>
                <n-grid :cols="2" :x-gap="10" :y-gap="2" responsive="screen">
                  <n-gi>
                    <n-form-item :label="l.documents.detail.equipmentType">
                      <n-input v-model:value="contractSideForm.checked_equipment"/>
                    </n-form-item>
                  </n-gi>
                  <n-gi>
                    <n-form-item :label="l.documents.detail.licenseNumber">
                      <n-input v-model:value="contractSideForm.license_number"/>
                    </n-form-item>
                  </n-gi>
                  <n-gi>
                    <n-form-item :label="l.documents.detail.manufacturer">
                      <n-input v-model:value="contractSideForm.manufacturer"/>
                    </n-form-item>
                  </n-gi>
                  <n-gi>
                    <n-form-item :label="l.documents.detail.model">
                      <n-input v-model:value="contractSideForm.model"/>
                    </n-form-item>
                  </n-gi>
                  <n-gi>
                    <n-form-item :label="l.documents.detail.serial">
                      <n-input v-model:value="contractSideForm.serial_number"/>
                    </n-form-item>
                  </n-gi>
                  <n-gi>
                    <n-form-item :label="l.documents.detail.workingLoad">
                      <n-input v-model:value="contractSideForm.load_capacity_work"/>
                    </n-form-item>
                  </n-gi>
                  <n-gi :span="2">
                    <n-form-item :label="l.documents.detail.equipmentDesc">
                      <n-input v-model:value="contractSideForm.equipment_description" :rows="2" type="textarea"/>
                    </n-form-item>
                  </n-gi>
                </n-grid>
              </div>
            </n-form>
          </div>
        </div>

        <!-- Extracted fields -->
        <div v-else class="data-card">
          <div class="data-card__head">
            <span class="data-card__title">{{ l.documents.detail.extracted }}</span>
            <div class="data-card__head-actions">
              <n-tag v-if="doc?.lite_import" :bordered="false" size="small" type="warning">
                {{ l.documents.detail.liteImport }}
              </n-tag>
              <n-tag v-if="docTemplate?.name" :bordered="false" size="small" type="info">
                {{ docTemplate.name }}
              </n-tag>
              <n-tag v-if="extractionRaw" :bordered="false" size="small" type="success">
                {{ t("documents.detail.fieldsCount", {n: extractedFields.filter(f => f.value !== null && f.value !== '').length}) }}
              </n-tag>
              <template v-if="editingFields">
                <button class="btn btn--ghost btn--xs" type="button" @click="cancelEdit">{{ l.common.cancel }}</button>
                <button
                    :class="{ 'btn--loading': savingFields }"
                    :disabled="savingFields"
                    class="btn btn--primary btn--xs"
                    type="button"
                    @click="saveFields"
                >
                  {{ l.common.save }}
                </button>
              </template>
              <template v-else-if="extractionRaw">
                <button class="btn btn--ghost btn--xs" type="button" @click="showEmptyFields = !showEmptyFields">
                  {{ showEmptyFields ? l.documents.detail.hideEmpty : l.documents.detail.showAll }}
                </button>
                <button class="btn btn--ghost btn--xs" type="button" @click="startEdit">
                  <n-icon :component="CreateOutline" class="btn-icon"/>
                  {{ l.common.edit }}
                </button>
              </template>
            </div>
          </div>
          <div class="data-card__body">
            <div v-if="!extractionRaw" class="data-empty">
              <span>{{ l.documents.detail.noExtracted }}</span>
            </div>
            <div v-else class="fields-table" :dir="dir">
              <div
                v-for="f in extractedFields"
                v-show="shouldShowExtractedField(f)"
                :key="f.key"
                :class="['fields-row', isMissingField(f) ? 'fields-row--missing' : '']"
              >
                <span class="fields-label">{{ f.label }}</span>
                <span :class="['fields-value', isEmailField(f.key) ? 'email-ltr' : '', isMissingField(f) ? 'fields-value--missing' : '']">
                  <template v-if="editingFields && !Array.isArray(f.value) && (f.value === null || typeof f.value !== 'object')">
                    <input
                      v-model="fieldEdits[f.key]"
                      :aria-label="f.label"
                      :dir="isEmailField(f.key) ? 'ltr' : undefined"
                      :placeholder="f.label"
                      :class="['fields-input', isEmailField(f.key) ? 'email-ltr' : '']"
                    />
                  </template>
                  <template v-else-if="Array.isArray(f.value)">{{ f.value.join(', ') || '—' }}</template>
                  <template v-else-if="f.value && typeof f.value === 'object'">{{ JSON.stringify(f.value) }}</template>
                  <template v-else>
                    {{ isMissingField(f) ? l.documents.detail.missing : displayExtractedValue(f) }}
                    <span v-if="(f as any).fromClient" class="fields-from-client">{{ l.documents.detail.fromClient }}</span>
                    <span v-if="isExpiredExtractedField(f)" class="fields-expired">{{ l.documents.detail.expired }}</span>
                  </template>
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Equipment table -->
        <div v-if="!showContractSidePanel && equipment.length" class="data-card">
          <div class="data-card__head">
            <span class="data-card__title">{{ l.documents.detail.inspectedEquipment }}</span>
            <n-tag :bordered="false" size="small">{{ t("documents.detail.itemsCount", {n: equipment.length}) }}</n-tag>
          </div>
          <div class="data-card__body">
            <n-data-table
              :bordered="false"
              :columns="equipmentColumns"
              :data="equipment"
              :pagination="false"
              size="small"
            />
          </div>
        </div>

        <!-- Raw text (admin only) -->
        <div v-if="displayText && authStore.user?.role === 'admin'" class="data-card">
          <div class="data-card__head">
            <span class="data-card__title">{{ l.documents.detail.rawText }}</span>
            <n-tag :bordered="false" size="small" type="info">{{ t("documents.detail.charsCount", {n: displayText.length.toLocaleString()}) }}</n-tag>
          </div>
          <div class="data-card__body data-card__body--no-pad">
            <n-scrollbar class="raw-scroll">
              <pre class="raw-text">{{ displayText }}</pre>
            </n-scrollbar>
          </div>
        </div>
      </section>
    </div>

    <n-spin v-if="!doc" :show="loading" class="loading-center" />

    <n-modal
      v-model:show="showExtractModal"
      preset="card"
      :title="l.documents.detail.extractTitle"
      style="width: min(480px, 94vw)"
      :mask-closable="!extracting"
    >
      <p class="extract-modal__lead">
        {{ l.documents.detail.extractLead }}
      </p>
      <n-select
        v-model:value="extractTemplateId"
        :options="templateSelectOptions"
        filterable
        :placeholder="l.documents.detail.chooseTemplate"
        :disabled="extracting"
      />
      <template #footer>
        <div class="extract-modal__footer">
          <button class="btn btn--ghost" type="button" :disabled="extracting" @click="showExtractModal = false">
            {{ l.common.cancel }}
          </button>
          <button
            class="btn btn--primary"
            type="button"
            :disabled="extracting || !extractTemplateId"
            @click="confirmExtract"
          >
            {{ extracting ? l.documents.detail.extracting : l.documents.detail.runExtract }}
          </button>
        </div>
      </template>
    </n-modal>
    <ReminderPreviewModal
      v-model:show="showReminderPreview"
      :reminder-id="previewReminderId"
      :reminder-title="previewReminderTitle"
    />
  </div>
</template>

<script setup lang="ts">
import {computed, onMounted, reactive, ref} from "vue";
import {useRoute, useRouter} from "vue-router";
import {
  NAlert,
  NButton,
  NDataTable,
  NForm,
  NFormItem,
  NGi,
  NGrid,
  NIcon,
  NInput,
  NModal,
  NScrollbar,
  NSelect,
  NSpin,
  NTag,
  useMessage,
} from "naive-ui";
import {
  ArrowBackOutline,
  CreateOutline,
  DocumentOutline,
  DownloadOutline,
  FlashOutline,
  OpenOutline,
  TrashOutline
} from "@vicons/ionicons5";
import {api} from "../services/apiService.js";
import StatusBadge from "../components/StatusBadge.vue";
import PageHeader from "../components/PageHeader.vue";
import {useI18n} from "../composables/useI18n.js";
import {useDevModal} from "../composables/useDevModal.js";
import ContractCard from "../components/contracts/ContractCard.vue";
import ReminderPreviewModal from "../components/modals/ReminderPreviewModal.vue";
import MissingFieldsModal from "../components/MissingFieldsModal.vue";
import type {ContractWithClient, DocTemplate, Document, ReminderWithContext} from "@shared/types.js";
import {
  listMissingDocumentFields,
  missingFieldsBlockReminders,
  templateUsesReminders,
  isPayslipLikeTemplate,
  isPayslipLikeExtraction,
  pickBestTemplateForExtraction,
  documentTypeFromTemplate,
  type MissingFieldItem,
} from "@shared/missingDocumentFields.js";
import {resolveMissingFieldInitialValue, normalizeDateForContract} from "@shared/documentDates.js";
import {useAuthStore} from "../stores/auth.js";
import {useConfirm} from "../composables/useConfirm.js";

const props = defineProps<{ docId?: string }>();

const authStore = useAuthStore();
const message = useMessage();
const {l, t, href, locale, dir, intl} = useI18n();
const {confirm} = useConfirm();
const router = useRouter();

const SERVER = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
const route = useRoute();
const resolvedId = () => props.docId ?? (route.params.id as string);
const doc = ref<Document | null>(null);
const notFound = ref(false);
const extractionRaw = ref<Record<string, any> | null>(null);
const extractionRawText = ref<string | null>(null);
const loading = ref(true);
const previewUrl = ref<string | null>(null);
const previewError = ref<string | null>(null);
const downloading = ref(false);
const extracting = ref(false);
const deleting = ref(false);
const linkedContracts = ref<ContractWithClient[]>([]);
const linkedReminders = ref<ReminderWithContext[]>([]);
const sendingReminderId = ref<number | null>(null);
const showReminderPreview = ref(false);
const previewReminderId = ref<number | string | null>(null);
const previewReminderTitle = ref<string | null>(null);

function openReminderPreview(reminder: ReminderWithContext) {
  previewReminderId.value = reminder.id;
  previewReminderTitle.value = reminder.title ?? doc.value?.file_name ?? null;
  showReminderPreview.value = true;
}
const docTemplate = ref<DocTemplate | null>(null);
const documentTypeDisplay = computed(() => {
  const fromTpl = documentTypeFromTemplate(docTemplate.value);
  if (fromTpl) return fromTpl;
  return String((doc.value as any)?.document_type ?? (doc.value as any)?.document_kind ?? "").trim();
});
const isInvoiceDocument = computed(() => {
  const kind = (doc.value as any)?.document_kind;
  const type = (doc.value as any)?.document_type;
  return kind === "invoice" || type?.toLowerCase().includes("invoice") || type?.toLowerCase().includes("חשבונית");
});
const missingFieldsList = ref<MissingFieldItem[]>([]);
const showMissingFieldsBanner = ref(false);
const showMissingFieldsModal = ref(false);
useDevModal("document.missingFields", showMissingFieldsModal);
const missingFieldsPrompted = ref(false);
const missingFieldInitials = ref<Record<string, string>>({});
const missingExpiryLabel = computed(() =>
  missingFieldsList.value.find((field) => field.critical)?.label ?? l.value.documents.detail.expiryDateFallback,
);
const missingFieldKeys = computed(() => new Set(missingFieldsList.value.map((f) => f.key)));
const editingFields = ref(false);
const savingFields = ref(false);
const fieldEdits = ref<Record<string, string>>({});
const showEmptyFields = ref(false);
const savingContractSide = ref(false);

const contractSideForm = reactive({
  contract_number: "",
  client_name: "",
  start_date: "",
  expiry_date: "",
  contact_person: "",
  contact_phone: "",
  contact_email: "",
  client_address: "",
  checked_equipment: "",
  license_number: "",
  manufacturer: "",
  model: "",
  serial_number: "",
  load_capacity_work: "",
  equipment_description: "",
});

const isPdf = computed(() => doc.value?.mime_type === "application/pdf");
const isImage = computed(() => doc.value?.mime_type?.startsWith("image/") ?? false);
const isSpreadsheet = computed(() =>
  doc.value?.mime_type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
  doc.value?.file_name?.toLowerCase().endsWith(".xlsx") ||
  doc.value?.file_name?.toLowerCase().endsWith(".xls")
);
const canExtractDocument = computed(() => doc.value?.document_source !== "generated");
const activeLinkedContract = computed(() => linkedContracts.value[0] ?? null);
const showContractSidePanel = computed(() =>
    route.query.from === "contracts" &&
    doc.value?.document_source === "generated" &&
    Boolean(activeLinkedContract.value)
);
const xlsxPreviewSheets = computed(() => {
  if (!isSpreadsheet.value || !displayText.value) return [];
  const sheets: Array<{ name: string; rows: string[][] }> = [];
  let current: { name: string; rows: string[][] } | null = null;

  for (const line of displayText.value.split(/\r?\n/)) {
    const sheetMatch = line.match(/^===\s*(.*?)\s*===$/);
    if (sheetMatch) {
      current = { name: sheetMatch[1] || "Sheet", rows: [] };
      sheets.push(current);
      continue;
    }
    if (!current) continue;
    if (!line.trim() || line.startsWith("--- detected") || line.startsWith("--- table")) continue;
    if (!line.includes("\t")) continue;
    current.rows.push(line.split("\t").map((cell) => cell.trim()));
    if (current.rows.length >= 80) current = null;
  }

  return sheets.filter((sheet) => sheet.rows.length).slice(0, 4);
});

function downloadEndpoint(id: string) {
  return props.docId
    ? `${SERVER}/api/admin/documents/${id}/download`
    : `${SERVER}/api/documents/${id}/download`;
}

async function loadPreview() {
  if (isSpreadsheet.value) return;
  if (!doc.value?.spaces_key) return;
  try {
    const res = await fetch(downloadEndpoint(String(doc.value.id)), { credentials: "include" });
    if (!res.ok) throw new Error(await res.text());
    const { url } = await res.json() as { url: string };
    previewUrl.value = url;
  } catch (e) {
    previewError.value = t("documentDetailMsg.previewFailed", {error: String(e)});
  }
}

async function openDownload() {
  if (!doc.value) return;
  downloading.value = true;
  try {
    const res = await fetch(downloadEndpoint(String(doc.value.id)), { credentials: "include" });
    if (!res.ok) throw new Error(await res.text());
    const { url } = await res.json() as { url: string };
    window.open(url, "_blank", "noopener");
  } catch (e) {
    message.error(t("documentDetailMsg.downloadFailed", {error: String(e)}));
  } finally {
    downloading.value = false;
  }
}

function openExternal() {
  if (previewUrl.value) window.open(previewUrl.value, "_blank", "noopener");
}

async function deleteDoc() {
  if (!doc.value) return;
  const currentDoc = doc.value;
  confirm({
    title: l.value.documentDetailMsg.deleteDocTitle,
    content: t("documentDetailMsg.deleteDocConfirm", {name: currentDoc.file_name}),
    confirmText: l.value.fieldPage.delete,
    onConfirm: async () => {
      deleting.value = true;
      try {
        await api.documents.delete(String(currentDoc.id));
        message.success(l.value.documentDetailMsg.docDeleted);
        router.push("/documents");
      } catch (e) {
        message.error(String(e));
      } finally {
        deleting.value = false;
      }
    },
  });
}

const showExtractModal = ref(false);
useDevModal("document.extract", showExtractModal);
const extractTemplateId = ref<string | null>(null);
const availableTemplates = ref<DocTemplate[]>([]);

const templateSelectOptions = computed(() =>
  availableTemplates.value.map((t) => ({
    label: t.name + (t.is_default ? ` · ${l.value.documentDetailMsg.default}` : ""),
    value: String(t.id),
  })),
);

async function openExtractModal() {
  if (!doc.value) return;
  if (!doc.value.raw_text?.trim()) {
    await rerunExtract();
    return;
  }
  // Document type is already known (e.g. a matched template or an explicit
  // template_id on the document) - skip the picker and re-extract directly.
  const knownTemplateId =
    (docTemplate.value?.id != null ? String(docTemplate.value.id) : null) ||
    (doc.value.template_id != null ? String(doc.value.template_id) : null);
  if (knownTemplateId) {
    await rerunExtract(knownTemplateId);
    return;
  }
  try {
    availableTemplates.value = await api.docTemplates.list();
  } catch {
    availableTemplates.value = [];
  }
  extractTemplateId.value =
    (availableTemplates.value.find((t) => t.name === (doc.value as any).document_type)?.id != null
      ? String(availableTemplates.value.find((t) => t.name === (doc.value as any).document_type)!.id)
      : null) ||
    (availableTemplates.value.find((t) => t.is_default)?.id != null
      ? String(availableTemplates.value.find((t) => t.is_default)!.id)
      : null) ||
    (availableTemplates.value[0]?.id != null ? String(availableTemplates.value[0].id) : null);
  showExtractModal.value = true;
}

async function confirmExtract() {
  if (!extractTemplateId.value) return;
  showExtractModal.value = false;
  await rerunExtract(extractTemplateId.value);
}

async function rerunExtract(templateId?: string) {
  if (!doc.value) return;
  extracting.value = true;
  try {
    if (!doc.value.raw_text?.trim()) {
      const result = await api.documents.reprocess(String(doc.value.id));
      if (result.document) doc.value = result.document;
      extractionRaw.value = result.fields ?? null;
      extractionRawText.value = null;
      message.success(l.value.documentDetailMsg.reprocessQueued);
      await reloadDoc();
      return;
    }
    const result = await api.documents.extract(String(doc.value.id), templateId);
    if (result.document) doc.value = result.document;
    extractionRaw.value = result.fields ?? null;
    extractionRawText.value = null;
    message.success(result.template ? `${l.value.documentDetailMsg.aiExtractDone} · ${result.template}` : l.value.documentDetailMsg.aiExtractDone);
    await reloadDoc();
  } catch (e) {
    message.error(String(e));
  } finally {
    extracting.value = false;
  }
}

function formatDate(d: string | null | undefined) {
  if (!d) return "—";
  const iso = parseDateOnly(d);
  if (iso) {
    const [year, month, day] = iso.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(intl.value);
  }
  const parsed = new Date(d);
  return Number.isNaN(parsed.getTime()) ? d : parsed.toLocaleDateString(intl.value);
}
function formatSize(bytes: number | null | undefined) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const DEFAULT_FIELD_KEYS = [
  "report_number",
  "client_company",
  "contact_person",
  "contact_phone",
  "client_email",
  "inspection_date",
  "expiry_date",
  "date_diff_months",
  "equipment_description",
  "checked_equipment",
  "license_number",
  "manufacturer",
  "model",
  "serial_number",
  "load_capacity",
  "findings",
  "notes",
] as const;

function humanizeFieldKey(key: string): string {
  return key.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function extractedFieldLabel(key: string, templateField?: {label_he?: string; label_en?: string}): string {
  const mapped = (l.value.documents.detail.fieldLabels as Record<string, string>)[key];
  if (locale.value === "en") {
    const en = templateField?.label_en?.trim();
    if (en && !/[\u0590-\u05FF]/.test(en)) return en;
    return mapped || humanizeFieldKey(key);
  }
  return templateField?.label_he?.trim() || mapped || key;
}

const defaultExtractedFields = computed(() =>
  DEFAULT_FIELD_KEYS.map((key) => ({key, label: extractedFieldLabel(key)})),
);

/** Hidden only when falling back to the default inspection schema (no template). */
const FALLBACK_SKIP_KEYS = new Set([
  "parties",
  "tasks",
  "amount",
  "currency",
  "client_address",
  "po_box",
  "client_zipcode",
  "contact_email",
  "email",
  "inspection_interval_months",
  "next_inspection_date",
]);

const ALWAYS_VISIBLE_FIELD_KEYS = new Set(["license_number"]);

/** Keys surfaced regardless of the template schema (see extractedFields). */
const FORCED_FIELD_KEYS = new Set(["client_email", "contact_email", "email"]);

function resolveExtractedFieldValue(
  key: string,
  raw: Record<string, unknown>,
  contractEmail: string | null,
): unknown {
  if (key === "client_email" || key === "contact_email" || key === "email") {
    return raw[key] ?? raw.client_email ?? raw.contact_email ?? raw.email ?? contractEmail ?? null;
  }
  if (key === "contact_phone") {
    return raw.contact_phone ?? raw.client_mobile ?? raw.client_phone ?? raw.mobile ?? raw.phone ?? null;
  }
  if (key === "report_number") {
    return raw.report_number ?? raw.document_number ?? raw.contract_number ?? null;
  }
  if (key === "equipment_description") {
    return raw.equipment_description ?? raw.description ?? raw.checked_equipment ?? raw.name ?? null;
  }
  if (key === "expiry_date") {
    return raw.expiry_date ?? raw.next_inspection_date ?? null;
  }
  if (key === "date_diff_months") {
    return raw.date_diff_months ?? raw.inspection_interval_months ?? null;
  }
  return raw[key] ?? null;
}

const extractedFields = computed(() => {
  const raw = extractionRaw.value ?? {};
  const template = docTemplate.value;
  const contractEmail = activeLinkedContract.value?.contact_email ?? null;
  const schema: { key: string; label: string }[] = [];
  const seen = new Set<string>();

  if (template?.fields?.length) {
    // Strict: show only fields defined on the linked doc-template.
    for (const field of template.fields) {
      const key = String(field.key ?? "").trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      schema.push({
        key,
        label: extractedFieldLabel(key, field),
      });
    }
    // The email drives reminder delivery, so it stays editable even when the
    // template schema omits it — otherwise "חסר אימייל" can never be resolved here.
    if (!seen.has("client_email") && !seen.has("contact_email") && !seen.has("email")) {
      seen.add("client_email");
      schema.push({ key: "client_email", label: extractedFieldLabel("client_email") });
    }
  } else {
    for (const field of defaultExtractedFields.value) {
      seen.add(field.key);
      schema.push(field);
    }
    // Without a template, surface any other extracted keys (except known noise).
    for (const key of Object.keys(raw)) {
      if (!key || key.startsWith("_") || seen.has(key) || FALLBACK_SKIP_KEYS.has(key)) continue;
      if (
        (key === "contact_email" || key === "email") &&
        (seen.has("client_email") || seen.has("contact_email"))
      ) {
        continue;
      }
      seen.add(key);
      schema.push({ key, label: extractedFieldLabel(key) });
    }
  }

  return schema.map((field) => ({
    key: field.key,
    label: field.label,
    value: resolveExtractedFieldValue(field.key, raw, contractEmail),
    fromClient:
      isEmailField(field.key) &&
      !(raw.client_email ?? raw.contact_email ?? raw.email) &&
      !!contractEmail,
  }));
});

function isEmailField(key: string) {
  return key === "client_email" || key === "contact_email" || key === "email";
}

function parseDateOnly(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  return normalizeDateForContract(value.trim());
}

function todayDateOnly(today = new Date()): string {
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

function isDateExtractedField(field: { key: string }): boolean {
  const tplType = docTemplate.value?.fields?.find((f) => f.key === field.key)?.type;
  if (tplType === "date") return true;
  return (
    field.key === "expiry_date" ||
    field.key === "inspection_date" ||
    field.key === "issue_date" ||
    field.key === "payment_due_date" ||
    field.key === "start_date" ||
    field.key === "next_inspection_date" ||
    field.key.endsWith("_date")
  );
}

function isExpiredExtractedField(field: { key: string; value: unknown }): boolean {
  if (field.key !== "expiry_date" && field.key !== docTemplate.value?.expiry_field) return false;
  const iso = parseDateOnly(field.value);
  return Boolean(iso && iso < todayDateOnly());
}

function displayExtractedValue(field: { key: string; value: unknown }): string {
  if (field.value == null || field.value === "") return "—";
  if (isDateExtractedField(field)) {
    return formatDate(String(field.value));
  }
  if (field.key === "amount" && typeof field.value === "number") {
    return field.value.toLocaleString("he-IL");
  }
  return String(field.value);
}

function isEmptyFieldValue(value: unknown): boolean {
  if (value == null || value === "") return true;
  if (typeof value === "string" && !value.trim()) return true;
  return Array.isArray(value) && value.length === 0;
}

function isMissingField(field: { key: string; value: unknown }): boolean {
  if (FORCED_FIELD_KEYS.has(field.key) || isRequiredTemplateField(field.key)) {
    return isEmptyFieldValue(field.value);
  }
  if (!missingFieldKeys.value.has(field.key)) return false;
  if (field.key === "expiry_date" || field.key === docTemplate.value?.expiry_field) {
    if (field.value == null || field.value === "") return true;
    if (typeof field.value === "string" && !field.value.trim()) return true;
    return false;
  }
  if (field.value == null || field.value === "") return true;
  if (typeof field.value === "string" && !field.value.trim()) return true;
  if (Array.isArray(field.value) && field.value.length === 0) return true;
  return false;
}

function isRequiredTemplateField(key: string): boolean {
  return Boolean(docTemplate.value?.fields?.some((f) => f.key === key && (f as any).required));
}

function shouldShowExtractedField(field: { key: string; value: unknown }) {
  if (editingFields.value || showEmptyFields.value) return true;
  if (isRequiredTemplateField(field.key)) return true;
  if (
    ALWAYS_VISIBLE_FIELD_KEYS.has(field.key) &&
    (!docTemplate.value?.fields?.length ||
      docTemplate.value.fields.some((f) => f.key === field.key))
  ) {
    return true;
  }
  if (missingFieldKeys.value.has(field.key)) return true;
  if (FORCED_FIELD_KEYS.has(field.key)) return true;
  if (Array.isArray(field.value)) return field.value.length > 0;
  return field.value !== null && field.value !== "";
}

const displayText = computed(() => extractionRawText.value ?? doc.value?.raw_text ?? null);

const equipment = computed<any[]>(() => {
  const raw = extractionRaw.value;
  if (!raw || !Array.isArray(raw._equipment)) return [];
  const rows = raw._equipment.filter((e: any) => e && e.name);
  // Older/AI-extracted documents sometimes only populate the flat top-level
  // fields (serial_number/load_capacity) and leave the structured _equipment
  // row blank. Backfill from those when there's a single unambiguous row.
  if (rows.length === 1) {
    const row = rows[0];
    if (!row.serial_number && raw.serial_number) row.serial_number = raw.serial_number;
    if ((!row.load_capacity_work || !row.load_capacity_work.length) && raw.load_capacity) {
      row.load_capacity_work = [raw.load_capacity];
    }
  }
  return rows;
});

function joinArr(v: unknown): string {
  if (Array.isArray(v)) return v.filter(Boolean).join(" / ");
  return v != null ? String(v) : "";
}

const equipmentColumns = computed(() => {
  const d = l.value.documents.detail;
  const all = [
    { title: d.colDescription, key: "name", ellipsis: true },
    { title: d.colManufacturer, key: "manufacturer", width: 110 },
    { title: d.colModel, key: "model", width: 120 },
    { title: d.colSerial, key: "serial_number", width: 130 },
    { title: d.colWorkLoad, key: "load_capacity_work", width: 110, render: (row: any) => joinArr(row.load_capacity_work) },
    { title: d.colTestLoad, key: "load_capacity_test", width: 110, render: (row: any) => joinArr(row.load_capacity_test) },
    { title: d.colRadius, key: "load_radius", width: 80, render: (row: any) => joinArr(row.load_radius) },
  ];
  const rows = equipment.value;
  const visible = all.filter(col => {
    return rows.some(row => {
      const v = row[col.key];
      if (Array.isArray(v)) return v.some(Boolean);
      return v !== null && v !== undefined && v !== "";
    });
  });
  if (dir.value !== "rtl") return visible;
  return visible
    .map(col => ({ ...col, align: "right" as const, titleAlign: "right" as const }))
    .reverse();
});

async function reloadDoc() {
  const id = resolvedId();
  extractionRaw.value = null;
  extractionRawText.value = null;
  docTemplate.value = null;
  doc.value = props.docId
    ? await api.admin.getDocument(id)
    : await api.documents.get(id);
  await loadLinkedContracts(id);
  const extractionPayload = await fetch(`${SERVER}/api/documents/${id}/extractions`, { credentials: "include" })
    .then((r) => r.ok ? r.json() : null)
    .catch(() => null);
  if (extractionPayload?.fields) {
    extractionRaw.value = extractionPayload.fields;
  } else if ((doc.value as any).extracted_fields) {
    try { extractionRaw.value = JSON.parse((doc.value as any).extracted_fields); } catch {}
  }
  await loadDocTemplate();
  await evaluateMissingFields();
}

async function loadDocTemplate() {
  if (!doc.value) {
    docTemplate.value = null;
    return;
  }
  if ((doc.value as any).lite_import) {
    docTemplate.value = null;
    return;
  }
  const extracted = extractionRaw.value ?? {};
  const preferredId = (doc.value as any).template_id != null
    ? String((doc.value as any).template_id)
    : null;

  try {
    const all = await api.docTemplates.list();
    const byOverlap = pickBestTemplateForExtraction(all, extracted, preferredId);
    if (byOverlap) {
      docTemplate.value = byOverlap;
      return;
    }
    if (preferredId) {
      const byId = all.find((t) => String(t.id) === preferredId);
      if (byId) {
        docTemplate.value = byId;
        return;
      }
      try {
        docTemplate.value = await api.docTemplates.get(preferredId);
        return;
      } catch { /* fall through */ }
    }
    const typeName = String((doc.value as any).document_type ?? "").trim();
    docTemplate.value = (typeName ? all.find((t) => t.name === typeName) : null) ?? null;
  } catch {
    docTemplate.value = null;
  }
}

async function evaluateMissingFields() {
  if (!doc.value || doc.value.processing_status !== "done") {
    missingFieldsList.value = [];
    showMissingFieldsBanner.value = false;
    return;
  }
  if (!docTemplate.value) {
    await loadDocTemplate();
  }
  const extracted = extractionRaw.value ?? {};

  // Payslip / templates without expiry: no missing-fields / reminder prompt.
  if (
    !templateUsesReminders(docTemplate.value) ||
    isPayslipLikeTemplate(docTemplate.value) ||
    isPayslipLikeExtraction(extracted)
  ) {
    missingFieldsList.value = [];
    showMissingFieldsBanner.value = false;
    showMissingFieldsModal.value = false;
    return;
  }

  missingFieldsList.value = listMissingDocumentFields(docTemplate.value, extracted, locale.value);
  missingFieldInitials.value = Object.fromEntries(
    missingFieldsList.value.map((field) => [
      field.key,
      resolveMissingFieldInitialValue(field.key, extracted, docTemplate.value),
    ]),
  );
  showMissingFieldsBanner.value =
    missingFieldsBlockReminders(missingFieldsList.value) && linkedReminders.value.length === 0;
  if (showMissingFieldsBanner.value && !missingFieldsPrompted.value) {
    missingFieldsPrompted.value = true;
    showMissingFieldsModal.value = true;
  }
}

async function onMissingFieldsSaved() {
  await reloadDoc();
  await loadLinkedReminders();
  await evaluateMissingFields();
}

async function loadLinkedContracts(documentId: string) {
  try {
    // Force-refresh: the linked contract's client_name/type is populated as
    // extraction/linking completes, so a cached (often empty) response would
    // leave the header showing dashes.
    linkedContracts.value = await api.contracts.byDocument(documentId, true);
    hydrateContractSidePanel();
    if (linkedContracts.value.length) {
      await loadLinkedReminders();
    }
  } catch {
    linkedContracts.value = [];
  }
}

function hydrateContractSidePanel() {
  const contract = activeLinkedContract.value;
  if (!contract) return;
  const manual = plainRecord(contract.manual_fields);
  const firstEquipment = Array.isArray((contract as any)._equipment)
      ? ((contract as any)._equipment[0] ?? null)
      : Array.isArray(manual._equipment)
          ? (manual._equipment[0] ?? null)
          : null;

  contractSideForm.contract_number = textValue(contract.contract_number ?? manual.report_number ?? manual.document_number);
  contractSideForm.client_name = textValue(contract.client_name ?? contract.counterparty ?? manual.client_company ?? manual.client_name);
  contractSideForm.start_date = dateOnly(contract.start_date ?? manual.inspection_date ?? manual.start_date);
  contractSideForm.expiry_date = dateOnly(contract.expiry_date ?? manual.expiry_date);
  contractSideForm.contact_person = textValue((contract as any).contact_person ?? manual.contact_person);
  contractSideForm.contact_phone = textValue((contract as any).contact_phone ?? manual.contact_phone);
  contractSideForm.contact_email = textValue((contract as any).contact_email ?? manual.contact_email ?? manual.client_email);
  contractSideForm.client_address = textValue((contract as any).client_address ?? manual.client_address);
  contractSideForm.checked_equipment = textValue(firstEquipment?.name ?? manual.checked_equipment ?? manual.name);
  contractSideForm.license_number = textValue(firstEquipment?.license_number ?? manual.license_number);
  contractSideForm.manufacturer = textValue(firstEquipment?.manufacturer ?? manual.manufacturer);
  contractSideForm.model = textValue(firstEquipment?.model ?? manual.model);
  contractSideForm.serial_number = textValue(firstEquipment?.serial_number ?? manual.serial_number);
  contractSideForm.load_capacity_work = textValue(firstArrayValue(firstEquipment?.load_capacity_work) ?? manual.load_capacity_work);
  contractSideForm.equipment_description = textValue((contract as any).equipment_description ?? manual.equipment_description ?? firstEquipment?.description);
}

function plainRecord(value: unknown): Record<string, any> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, any>;
}

function textValue(value: unknown): string {
  if (Array.isArray(value)) return value.filter(Boolean).join(" / ");
  return value == null ? "" : String(value);
}

function firstArrayValue(value: unknown): string {
  return Array.isArray(value) ? textValue(value[0]) : textValue(value);
}

function dateOnly(value: unknown): string {
  const text = textValue(value);
  return text.includes("T") ? text.slice(0, 10) : text;
}

async function saveContractSidePanel() {
  const contract = activeLinkedContract.value;
  if (!contract) return;
  savingContractSide.value = true;
  try {
    const existingManual = plainRecord(contract.manual_fields);
    const equipmentRow = {
      ...(Array.isArray(existingManual._equipment) ? existingManual._equipment[0] : {}),
      name: contractSideForm.checked_equipment,
      manufacturer: contractSideForm.manufacturer,
      model: contractSideForm.model,
      serial_number: contractSideForm.serial_number,
      license_number: contractSideForm.license_number,
      load_capacity_work: contractSideForm.load_capacity_work ? [contractSideForm.load_capacity_work] : [],
      description: contractSideForm.equipment_description,
      category: (Array.isArray(existingManual._equipment) ? existingManual._equipment[0]?.category : null) ?? "lift",
    };
    const manual_fields = {
      ...existingManual,
      document_number: contractSideForm.contract_number,
      contract_number: contractSideForm.contract_number,
      report_number: contractSideForm.contract_number,
      client_company: contractSideForm.client_name,
      client_name: contractSideForm.client_name,
      contact_person: contractSideForm.contact_person,
      contact_phone: contractSideForm.contact_phone,
      contact_email: contractSideForm.contact_email,
      client_email: contractSideForm.contact_email,
      client_address: contractSideForm.client_address,
      start_date: contractSideForm.start_date,
      inspection_date: contractSideForm.start_date,
      check_date: contractSideForm.start_date,
      expiry_date: contractSideForm.expiry_date,
      checked_equipment: contractSideForm.checked_equipment,
      name: contractSideForm.checked_equipment,
      license_number: contractSideForm.license_number,
      manufacturer: contractSideForm.manufacturer,
      model: contractSideForm.model,
      serial_number: contractSideForm.serial_number,
      load_capacity_work: contractSideForm.load_capacity_work,
      equipment_description: contractSideForm.equipment_description,
      _equipment: [equipmentRow],
    };

    await api.contracts.update(String(contract.id), {
      contract_number: contractSideForm.contract_number || undefined,
      start_date: contractSideForm.start_date || undefined,
      expiry_date: contractSideForm.expiry_date || undefined,
      counterparty: contractSideForm.client_name || undefined,
      summary: contractSideForm.equipment_description || contractSideForm.checked_equipment || undefined,
      manual_fields,
      skip_reminders: true,
    } as any);
    message.success(l.value.inspectionModalMsg.updated);
    await loadLinkedContracts(String(doc.value?.id ?? resolvedId()));
  } catch (e) {
    message.error(String(e));
  } finally {
    savingContractSide.value = false;
  }
}

function openLinkedContract() {
  const contract = activeLinkedContract.value;
  if (!contract) return;
  router.push(`/contracts?edit=${encodeURIComponent(String(contract.id))}&returnTo=${encodeURIComponent(route.fullPath)}`);
}

async function loadLinkedReminders() {
  try {
    // Filtered server-side: this used to pull limit=1000 and narrow in the browser,
    // which made the endpoint resolve context for every reminder the user owns.
    const ids = linkedContracts.value.map((contract) => String(contract.id));
    if (!ids.length) {
      linkedReminders.value = [];
      return;
    }
    const { rows } = await api.reminders.list({ sourceIds: ids.join(","), limit: 200 });
    const idSet = new Set(ids);
    linkedReminders.value = rows.filter((reminder) =>
      reminder.source_id != null && idSet.has(String(reminder.source_id))
    );
  } catch {
    linkedReminders.value = [];
  }
}

function editLinkedContract(contract: ContractWithClient) {
  router.push(`/contracts?edit=${encodeURIComponent(String(contract.id))}&returnTo=${encodeURIComponent(route.fullPath)}`);
}

function openContractDocument(contract: ContractWithClient) {
  if (!contract.document_id) return;
  if (String(contract.document_id) === String(route.params.id)) return;
  router.push(`/documents/${contract.document_id}`);
}

function deleteLinkedContract(contract: ContractWithClient) {
  confirm({
    title: l.value.documentDetailMsg.deleteInspectionTitle,
    content: t("documentDetailMsg.deleteInspectionConfirm", {name: String(contract.contract_number ?? contract.id)}),
    confirmText: l.value.fieldPage.delete,
    onConfirm: async () => {
      try {
        await api.contracts.delete(String(contract.id), { deleteRelatedReminders: true });
        linkedContracts.value = linkedContracts.value.filter((row) => String(row.id) !== String(contract.id));
        linkedReminders.value = linkedReminders.value.filter((row) => String(row.source_id) !== String(contract.id));
        message.success(l.value.documentDetailMsg.inspectionDeleted);
      } catch (e) {
        message.error(String(e));
      }
    },
  });
}

function remindersForContract(contractId: string | number): ReminderWithContext[] {
  return linkedReminders.value.filter((reminder) => String(reminder.source_id) === String(contractId));
}

function deleteLinkedReminder(reminder: ReminderWithContext) {
  confirm({
    title: l.value.documentDetailMsg.deleteReminderTitle,
    content: t("documentDetailMsg.deleteReminderConfirm", {name: reminder.title}),
    confirmText: l.value.fieldPage.delete,
    onConfirm: async () => {
      try {
        await api.reminders.delete(reminder.id);
        linkedReminders.value = linkedReminders.value.filter((row) => row.id !== reminder.id);
        message.success(l.value.documentDetailMsg.reminderDeleted);
      } catch (e) {
        message.error(String(e));
      }
    },
  });
}

async function dismissLinkedReminder(reminder: ReminderWithContext) {
  try {
    await api.reminders.dismiss(reminder.id);
    linkedReminders.value = linkedReminders.value.map((row) =>
        row.id === reminder.id ? {...row, status: "dismissed"} : row,
    );
    message.success(l.value.documentDetailMsg.reminderDismissed);
  } catch (e) {
    message.error(String(e));
  }
}

async function sendLinkedReminder(reminder: ReminderWithContext) {
  sendingReminderId.value = reminder.id;
  try {
    const res = await api.reminders.sendNow(reminder.id);
    if (res.success) {
      linkedReminders.value = linkedReminders.value.map((row) =>
          row.id === reminder.id ? {...row, status: "sent"} : row,
      );
      message.success(l.value.documentDetailMsg.reminderSent);
    } else {
      message.error(res.error ?? l.value.documentDetailMsg.sendError);
    }
  } catch (e) {
    message.error(String(e));
  } finally {
    sendingReminderId.value = null;
  }
}

function contractKind(contract: ContractWithClient): "contract" | "inspection" | "all" {
  const text = `${contract.contract_type ?? ""} ${contract.document_name ?? ""}`;
  return text.includes("תסקיר") || text.toLowerCase().includes("inspection") ? "inspection" : "contract";
}

function startEdit() {
  fieldEdits.value = Object.fromEntries(
    extractedFields.value.map(f => [f.key, f.value != null && !Array.isArray(f.value) && typeof f.value !== 'object' ? String(f.value) : ''])
  );
  editingFields.value = true;
}

function cancelEdit() {
  editingFields.value = false;
  fieldEdits.value = {};
}

async function saveFields() {
  if (!doc.value) return;
  savingFields.value = true;
  try {
    await api.documents.updateFields(String(doc.value.id), fieldEdits.value);
    editingFields.value = false;
    fieldEdits.value = {};
    message.success(l.value.documentDetailMsg.fieldsUpdated);
    await reloadDoc();
  } catch (e) {
    message.error(String(e));
  } finally {
    savingFields.value = false;
  }
}

onMounted(async () => {
  try {
    await reloadDoc();
    loadPreview();
  } catch (e) {
    notFound.value = true;
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.doc-detail { padding-bottom: 24px; }

.extract-modal__lead {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.45;
}

.extract-modal__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.doc-detail-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 10px;
}

.rbtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 38px;
  padding: 0 14px;
  border: 1px solid var(--border-color);
  border-radius: 999px;
  background: transparent;
  color: var(--text-primary);
  cursor: pointer;
  font: inherit;
  font-size: 14px;
  line-height: 1;
  transition: background var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast), transform var(--transition-fast);
  white-space: nowrap;
}

.rbtn:hover:not(.rbtn--primary):not(.rbtn--danger):not(:disabled) {
  background: var(--bg-hover);
  border-color: var(--border-strong);
}

.rbtn:active {
  transform: scale(0.97);
}

.rbtn:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.rbtn--primary {
  background: var(--brand-color);
  border-color: var(--brand-color);
  color: var(--text-inverse, #fff);
  font-weight: 600;
}

.rbtn--primary:hover:not(:disabled) {
  background: var(--brand-color-hover);
  border-color: var(--brand-color-hover);
  color: var(--text-inverse, #fff);
}

.rbtn--primary:active:not(:disabled) {
  background: var(--brand-color-pressed);
  border-color: var(--brand-color-pressed);
}

.rbtn--danger {
  background: transparent;
  border-color: rgba(208, 48, 80, 0.35);
  color: #d03050;
}

.rbtn--loading {
  opacity: 0.75;
  pointer-events: none;
}

.rbtn--loading::before {
  content: "";
  width: 12px;
  height: 12px;
  border: 2px solid currentColor;
  border-inline-start-color: transparent;
  border-radius: 50%;
  animation: spin 0.75s linear infinite;
  flex: 0 0 auto;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.linked-contracts {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-bottom: 20px;
}

.doc-detail__grid {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

@media (max-width: 1024px) {
  .doc-detail__grid { grid-template-columns: 1fr; }
}

/* ── Left column ─────────────────────────────────────────────────────────── */
.doc-detail__left { display: flex; flex-direction: column; gap: 16px; position: sticky; top: 16px; }

@media (max-width: 1024px) {
  .doc-detail__left { position: static; }
}

.preview-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.preview-card__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border-color);
  background: var(--bg-elevated);
}
.preview-card__title { font-size: 13px; font-weight: 600; color: var(--text-primary); }
.preview-card__body {
  background: #1a1a1a;
  min-height: 640px;
  height: calc(100vh - 220px);
  max-height: 900px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.preview-card__body--sheet {
  background: var(--bg-card);
  align-items: flex-start;
  justify-content: flex-start;
  overflow: auto;
  padding: 0;
  color: var(--text-primary);
}
.preview-frame { width: 100%; height: 100%; border: none; background: #fff; }
.preview-img { max-width: 100%; max-height: 100%; object-fit: contain; }
.xlsx-preview {
  align-self: stretch;
  width: 100%;
  overflow: auto;
  background: var(--bg-card);
  color: var(--text-primary);
  padding: 12px;
}
.xlsx-sheet + .xlsx-sheet { margin-top: 18px; }
.xlsx-sheet__name {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 8px 10px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-color);
  border-bottom: none;
  font-size: 13px;
  font-weight: 600;
}
.xlsx-table-wrap { overflow: auto; border: 1px solid var(--border-color); }
.xlsx-table {
  width: max-content;
  min-width: 100%;
  border-collapse: collapse;
  direction: rtl;
  background: var(--bg-card);
  font-size: 12px;
}
.xlsx-table td {
  min-width: 90px;
  max-width: 240px;
  padding: 6px 8px;
  border: 1px solid var(--border-color);
  white-space: pre-wrap;
  vertical-align: top;
}
.preview-empty {
  color: var(--text-muted);
  font-size: 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 20px;
  text-align: center;
}
.preview-empty--error { color: #e88080; }

/* ── Meta card ───────────────────────────────────────────────────────────── */
.meta-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  padding: 14px 16px;
}
.meta-card__title { font-size: 13px; font-weight: 600; color: var(--text-primary); margin-bottom: 10px; }
.meta-grid { display: flex; flex-direction: column; gap: 6px; }
.meta-row { display: flex; justify-content: space-between; font-size: 12px; gap: 12px; }
.meta-row__label { color: var(--text-muted); }
.meta-row__value { color: var(--text-primary); font-weight: 500; }

/* ── Right column ────────────────────────────────────────────────────────── */
.doc-detail__right { display: flex; flex-direction: column; gap: 16px; min-width: 0; }

.data-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: 14px;
  overflow: hidden;
}
.data-card__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-color);
  background: var(--bg-elevated);
}
.data-card__head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.data-card__title { font-size: 14px; font-weight: 600; color: var(--text-primary); }
.data-card__body { padding: 14px 16px; }
.data-card__body--no-pad { padding: 0; }

.data-empty {
  text-align: center;
  padding: 32px 16px;
  color: var(--text-muted);
  font-size: 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.contract-side-card {
  direction: rtl;
}

.contract-side-card__sub {
  margin-top: 3px;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.4;
}

.contract-side-form :deep(.n-form-item) {
  margin-bottom: 0;
}

.contract-side-form :deep(.n-form-item-label) {
  min-height: 18px;
  padding-bottom: 3px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.contract-side-form :deep(.n-input),
.contract-side-form :deep(.n-input .n-input-wrapper) {
  --n-border-radius: 6px;
  min-height: 32px;
  background: var(--bg-card);
}

.contract-side-form :deep(.n-input__input-el),
.contract-side-form :deep(.n-input__textarea-el) {
  font-family: inherit;
  font-size: 13px;
}

.contract-side-section {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border-color);
}

.contract-side-section__title {
  margin-bottom: 8px;
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 700;
}

/* ── Fields table ────────────────────────────────────────────────────────── */
.fields-table { display: flex; flex-direction: column; }
.fields-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid var(--border-color);
}
.fields-row:last-child { border-bottom: none; }
.fields-label {
  flex: 0 0 140px;
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 500;
}
.fields-value {
  flex: 1;
  font-size: 13px;
  color: var(--text-primary);
  word-break: break-word;
}
.fields-input {
  width: 100%;
  font-size: 13px;
  font-family: inherit;
  color: var(--text-primary);
  background: var(--bg-body);
  border: 1px solid var(--brand-color);
  border-radius: 6px;
  padding: 4px 8px;
  outline: none;
  unicode-bidi: plaintext;
  box-sizing: border-box;
}
.fields-input.email-ltr,
.fields-value.email-ltr {
  direction: ltr;
  unicode-bidi: isolate;
  text-align: left;
}
.fields-expired {
  color: var(--danger, #d03050);
  font-weight: 600;
}
.fields-from-client {
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 400;
}
.fields-row--missing {
  background: rgba(208, 48, 80, 0.06);
  border-radius: 4px;
  padding-inline: 8px;
  margin-inline: -8px;
}
.fields-row--missing .fields-label {
  color: var(--color-error, #d03050);
}
.fields-value--missing {
  color: var(--color-error, #d03050);
  font-style: italic;
}
.fields-input:focus {
  box-shadow: 0 0 0 2px rgba(99, 226, 183, 0.2);
}

/* ── Raw text ────────────────────────────────────────────────────────────── */
.raw-scroll { max-height: 500px; }
.raw-text {
  white-space: pre-wrap;
  direction: rtl;
  font-size: 12px;
  line-height: 1.6;
  font-family: inherit;
  padding: 14px 16px;
  margin: 0;
  color: var(--text-primary);
}

/* ── Loading ─────────────────────────────────────────────────────────────── */
.loading-center { padding: 80px; display: flex; justify-content: center; }

@media (max-width: 720px) {
  .doc-detail-actions,
  .rbtn {
    width: 100%;
  }
}
</style>
