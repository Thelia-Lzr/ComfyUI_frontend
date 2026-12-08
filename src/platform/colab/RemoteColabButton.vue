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
      <DialogContent class="flex flex-col gap-4 p-5" size="sm">
        <div class="flex items-center justify-between">
          <DialogTitle class="text-lg">{{
            t('colab.title')
          }}</DialogTitle>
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
        <DialogDescription>{{
          t('colab.description')
        }}</DialogDescription>
        <p v-if="colab.status.busy" class="text-sm" role="status">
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

import { api } from '@/scripts/api'
import { colabGpus, useColabStore } from './colabStore'

const { t } = useI18n()
const colab = useColabStore()
const code = ref('')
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
  (open) => {
    if (open) void colab.refresh()
    else code.value = ''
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
