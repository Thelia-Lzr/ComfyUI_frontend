<template>
  <Button
    v-if="colab.status?.supported"
    variant="muted-textonly"
    size="sm"
    class="shrink-0 gap-1.5"
    :aria-label="t('colab.title')"
    data-testid="remote-colab"
    @click="colab.open = true"
  >
    <i
      :class="
        colab.status.busy
          ? 'icon-[lucide--loader-circle] animate-spin'
          : 'icon-[lucide--cloud]'
      "
    />
    {{ t('colab.title') }}
    <span v-if="colab.status.gpu" class="text-muted-foreground">{{
      colab.status.gpu
    }}</span>
  </Button>
  <Dialog v-if="colab.status?.supported" v-model:open="colab.open">
    <DialogPortal>
      <DialogOverlay />
      <DialogContent class="flex max-h-[85vh] flex-col gap-4 p-5" size="lg">
        <div class="flex items-center justify-between">
          <DialogTitle class="text-lg">{{ t('colab.title') }}</DialogTitle>
          <DialogClose>
            <Button
              size="icon"
              variant="muted-textonly"
              :aria-label="t('g.close')"
            >
              <i class="icon-[lucide--x]" />
            </Button>
          </DialogClose>
        </div>
        <DialogDescription>{{ t('colab.description') }}</DialogDescription>
        <p v-if="colab.status.phase !== 'idle'" class="text-sm" role="status">
          {{ t('colab.phase.' + colab.status.phase) }}
        </p>
        <p
          v-if="colab.error || colab.status.error || colab.unreachable"
          role="alert"
          class="text-sm text-destructive"
        >
          {{ colab.error || colab.status.error || t('colab.unreachable') }}
        </p>
        <form
          v-if="authLink"
          class="flex flex-col gap-2"
          @submit.prevent="authorize"
        >
          <a
            :href="authLink"
            target="_blank"
            rel="noopener noreferrer"
            class="underline"
          >
            {{ t('colab.authorizeGoogle') }}
          </a>
          <label class="flex flex-col gap-1 text-sm">
            {{ t('colab.code') }}
            <input
              v-model="code"
              type="password"
              autocomplete="off"
              required
              class="rounded-md border bg-transparent px-2 py-1.5"
            />
          </label>
          <Button type="submit" :disabled="colab.pending || !code.trim()">{{
            t('colab.continue')
          }}</Button>
        </form>
        <template v-else-if="!colab.status.installed">
          <Button
            :disabled="colab.pending || colab.status.busy"
            @click="colab.operate('install')"
          >
            <i class="icon-[lucide--download]" /> {{ t('colab.install') }}
          </Button>
        </template>
        <div v-else class="flex flex-wrap items-end gap-2">
          <p v-if="colab.status.gpu" class="mr-auto self-center text-sm">
            {{ t('colab.session', { gpu: colab.status.gpu }) }}
          </p>
          <label v-else class="mr-auto flex flex-col gap-1 text-sm">
            {{ t('colab.gpu') }}
            <select
              v-model="colab.gpu"
              class="rounded-md border bg-secondary px-2 py-1.5"
              :disabled="busy"
            >
              <option v-for="gpu in colabGpus" :key="gpu">{{ gpu }}</option>
            </select>
          </label>
          <Button
            v-if="!colab.status.gpu"
            :disabled="busy"
            @click="colab.operate('connect')"
            >{{ t('colab.connect') }}</Button
          >
          <Button
            v-else
            variant="secondary"
            :disabled="busy"
            @click="colab.operate('stop')"
            >{{ t('colab.stop') }}</Button
          >
        </div>
        <section
          v-if="colab.status.gpu"
          class="flex min-h-52 flex-col gap-3 border-t pt-4"
          aria-labelledby="colab-model-list-heading"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="colab-model-list-heading" class="font-medium">
              {{ t('colab.remoteLibrary') }}
              <span
                v-if="colab.status.remoteModels"
                class="ml-1 text-sm text-muted-foreground"
              >
                {{ colab.status.remoteModels.length }}
              </span>
            </h2>
            <Button
              variant="secondary"
              size="sm"
              :disabled="busy"
              @click="colab.operate('refresh-models')"
            >
              <i class="icon-[lucide--refresh-cw]" />
              {{ t('g.refresh') }}
            </Button>
          </div>
          <SearchInput
            v-if="colab.status.remoteModels?.length"
            v-model="search"
            :accessible-label="t('colab.searchRemoteModels')"
            :placeholder="t('colab.searchRemoteModels')"
            :clear-label="t('g.clear')"
          />
          <p
            v-if="!colab.status.remoteModels"
            class="text-sm text-muted-foreground"
          >
            {{ t('colab.remoteLibraryPending') }}
          </p>
          <p
            v-else-if="!colab.status.remoteModels.length"
            class="text-sm text-muted-foreground"
          >
            {{ t('colab.remoteLibraryEmpty') }}
          </p>
          <p
            v-else-if="!visibleModels.length"
            class="text-sm text-muted-foreground"
          >
            {{ t('colab.remoteLibraryNoMatches') }}
          </p>
          <ul
            v-else
            class="min-h-0 flex-1 divide-y overflow-y-auto rounded-md border"
          >
            <li
              v-for="model in visibleModels"
              :key="model.directory + '/' + model.name"
              class="flex items-center gap-2 px-3 py-2 text-sm"
            >
              <i
                class="icon-[lucide--cloud-check] text-muted-foreground"
                aria-hidden="true"
              />
              <span class="min-w-0 flex-1 truncate" :title="model.name">{{
                model.name
              }}</span>
              <span class="shrink-0 text-xs text-muted-foreground">{{
                model.directory
              }}</span>
            </li>
          </ul>
        </section>
        <a
          v-if="colab.status.hasResult"
          :href="api.apiURL('/colab/result')"
          download
          class="text-sm underline"
        >
          {{ t('colab.result') }}
        </a>
      </DialogContent>
    </DialogPortal>
  </Dialog>
</template>

<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import Button from '@comfyorg/design-system/button/Button'
import Dialog from '@comfyorg/design-system/dialog/Dialog'
import DialogClose from '@comfyorg/design-system/dialog/DialogClose'
import DialogContent from '@comfyorg/design-system/dialog/DialogContent'
import DialogDescription from '@comfyorg/design-system/dialog/DialogDescription'
import DialogOverlay from '@comfyorg/design-system/dialog/DialogOverlay'
import DialogPortal from '@comfyorg/design-system/dialog/DialogPortal'
import DialogTitle from '@comfyorg/design-system/dialog/DialogTitle'
import SearchInput from '@comfyorg/design-system/search-input/SearchInput'

import { api } from '@/scripts/api'
import { colabGpus, useColabStore } from './colabStore'

const { t } = useI18n()
const colab = useColabStore()
const code = ref('')
const search = ref('')
const visibleModels = computed(() => {
  const query = search.value.trim().toLocaleLowerCase()
  return (colab.status?.remoteModels ?? []).filter((model) =>
    (model.directory + '/' + model.name).toLocaleLowerCase().includes(query)
  )
})
const busy = computed(() => colab.pending || colab.status?.busy)
const authLink = computed(() =>
  colab.status?.authUrl?.startsWith('https://accounts.google.com/')
    ? colab.status.authUrl
    : undefined
)
const { pause, resume } = useIntervalFn(() => void colab.refresh(), 1000, {
  immediate: false
})
watch(
  () => colab.open,
  async (open) => {
    if (open) {
      await colab.refresh()
      if (
        colab.open &&
        colab.status?.gpu &&
        !colab.status.remoteModels &&
        !busy.value
      ) {
        await colab.operate('refresh-models')
      }
    } else {
      code.value = ''
      search.value = ''
    }
  }
)
watch(
  () => colab.open || colab.status?.busy === true,
  (active) => {
    if (active) resume()
    else pause()
  },
  { immediate: true }
)
onMounted(() => void colab.refresh())

async function authorize() {
  const authorizationCode = code.value.trim()
  code.value = ''
  await colab.operate('authorize', { code: authorizationCode })
}
</script>
