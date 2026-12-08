import { isComboInputSpec } from '@comfyorg/object-info-parser/schemas/nodeDefSchemaV2'

import {
  enrichWithEmbeddedMetadata,
  isModelFileName
} from '@/platform/workflowErrors/missingModel/missingModelScan'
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

export async function collectColabWorkflow() {
  const { workflow, output } = await useApp().graphToPrompt()
  const defs = new Map(Object.entries(useNodeDefStore().nodeDefsByName))
  const pending = Object.keys(output).filter(
    (id) => defs.get(output[id].class_type)?.output_node
  )
  const visited = new Set<string>()
  const models: MissingModelCandidate[] = []
  const media = new Set<string>()

  while (pending.length) {
    const id = pending.pop()
    if (!id || visited.has(id)) continue
    visited.add(id)
    const { class_type: nodeType, inputs } = output[id]
    for (const [widgetName, value] of Object.entries(inputs)) {
      if (
        Array.isArray(value) &&
        value.length === 2 &&
        typeof value[1] === 'number' &&
        typeof value[0] === 'string' &&
        Object.hasOwn(output, value[0])
      ) {
        pending.push(value[0])
      }
      if (typeof value !== 'string' || !value) continue
      const spec = defs.get(nodeType)?.inputs[widgetName]
      if (
        spec &&
        isComboInputSpec(spec) &&
        (spec.image_upload ||
          spec.animated_image_upload ||
          spec.audio_upload ||
          spec.video_upload)
      ) {
        media.add(value)
        continue
      }
      const mapping = modelInputs.find(
        ([, type, selector]) =>
          type === nodeType && matchesWidgetName(widgetName, selector)
      )
      if (
        (mapping &&
          ![
            'None',
            'none',
            'taesd',
            'taesdxl',
            'taesd3',
            'taef1',
            'pixel_space'
          ].includes(value)) ||
        (spec && isComboInputSpec(spec) && isModelFileName(value))
      ) {
        models.push({
          name: value,
          nodeType,
          widgetName,
          directory: mapping?.[0],
          isAssetSupported: false,
          isMissing: undefined
        })
      }
    }
  }

  for (const [id, node] of Object.entries(output)) {
    if (!defs.has(node.class_type)) visited.add(id)
  }

  return {
    workflow,
    prompt: Object.fromEntries([...visited].map((id) => [id, output[id]])),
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
