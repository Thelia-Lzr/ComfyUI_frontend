import type { ComfyApiWorkflow } from '@comfyorg/graph-model/workflowSchema'
import type { InputSpec } from '@comfyorg/object-info-parser/schemas/nodeDefSchemaV2'
import { isComboInputSpec } from '@comfyorg/object-info-parser/schemas/nodeDefSchemaV2'

import {
  enrichWithEmbeddedMetadata,
  isModelFileName
} from '@/platform/workflowErrors/missingModel/missingModelScan'
import type { ComfyNodeDefImpl } from '@/core/graph/nodeDef/ComfyNodeDefImpl'
import type { MissingModelCandidate } from '@/platform/workflowErrors/missingModel/types'
import { useApp } from '@/scripts/appInstance'
import { useNodeDefStore } from '@/stores/nodeDefStore'
import { MODEL_NODE_MAPPINGS } from '@/stores/modelNodeMappings'
import { matchesWidgetName } from '@/utils/widgetBinding'

const modelInputs = [
  ['checkpoints', 'CheckpointLoader', 'ckpt_name'],
  ['configs', 'CheckpointLoader', 'config_name'],
  ['text_encoders', 'DualCLIPLoader', /^clip_name[12]$/],
  ['text_encoders', 'TripleCLIPLoader', /^clip_name[123]$/],
  ['text_encoders', 'QuadrupleCLIPLoader', /^clip_name[1234]$/],
  ...MODEL_NODE_MAPPINGS
] as const

function inputLink(value: unknown): string | undefined {
  if (!Array.isArray(value) || value.length !== 2) return
  const [node, slot] = value
  if (typeof node === 'string' && typeof slot === 'number') return node
}

function selectExecutionNodes(
  output: ComfyApiWorkflow,
  defs: ReadonlyMap<string, ComfyNodeDefImpl>
) {
  const pending = Object.keys(output).filter((id) => {
    const def = defs.get(output[id].class_type)
    return def?.output_node ?? true
  })
  const visited = new Set<string>()
  while (pending.length) {
    const id = pending.pop()
    if (id === undefined || visited.has(id)) continue
    visited.add(id)
    for (const value of Object.values(output[id].inputs)) {
      const linked = inputLink(value)
      if (linked !== undefined && Object.hasOwn(output, linked)) {
        pending.push(linked)
      }
    }
  }
  return Object.fromEntries([...visited].map((id) => [id, output[id]]))
}

function isMediaInput(spec: InputSpec | undefined): boolean {
  if (!spec || !isComboInputSpec(spec)) return false
  return Boolean(
    spec.image_upload ||
    spec.animated_image_upload ||
    spec.audio_upload ||
    spec.video_upload
  )
}

const bundledModels = new Set([
  'None',
  'none',
  'taesd',
  'taesdxl',
  'taesd3',
  'taef1',
  'pixel_space'
])

function modelCandidate(
  nodeType: string,
  widgetName: string,
  name: string,
  spec: InputSpec | undefined
): MissingModelCandidate | undefined {
  if (bundledModels.has(name)) return
  const mapping = modelInputs.find(
    ([, type, selector]) =>
      type === nodeType && matchesWidgetName(widgetName, selector)
  )
  if (!mapping && !(spec && isComboInputSpec(spec) && isModelFileName(name)))
    return
  return {
    name,
    nodeType,
    widgetName,
    directory: mapping?.[0],
    isAssetSupported: false,
    isMissing: undefined
  }
}

export async function collectColabWorkflow() {
  const { workflow, output } = await useApp().graphToPrompt()
  const defs = new Map(Object.entries(useNodeDefStore().nodeDefsByName))
  const prompt = selectExecutionNodes(output, defs)
  const models: MissingModelCandidate[] = []
  const media = new Set<string>()
  for (const { class_type: nodeType, inputs } of Object.values(prompt)) {
    for (const [widgetName, value] of Object.entries(inputs)) {
      if (typeof value !== 'string' || !value) continue
      const spec = defs.get(nodeType)?.inputs[widgetName]
      if (isMediaInput(spec)) {
        media.add(value)
        continue
      }
      const model = modelCandidate(nodeType, widgetName, value, spec)
      if (model) models.push(model)
    }
  }

  return {
    workflow,
    prompt,
    models: enrichWithEmbeddedMetadata(models, workflow).map((model) => ({
      name: model.name,
      directory: model.directory,
      url: model.url,
      sha256:
        model.hashType?.toLowerCase() === 'sha256' ? model.hash : undefined
    })),
    media: [...media]
  }
}
