import type { FieldPath, FieldPathValue, FieldValues, UseFormReturn } from 'react-hook-form'
import type { FormAdapter } from '@voxkit/forms'

export type FormPaths<T extends FieldValues> = {
  [P in FieldPath<T>]: FieldPathValue<T, P>
}

export function reactHookForm<T extends FieldValues>(
  form: Pick<UseFormReturn<T>, 'getValues' | 'setValue' | 'setFocus' | 'setError' | 'clearErrors' | 'getFieldState' | 'trigger'>,
): FormAdapter<FormPaths<T>> {
  return {
    read: name => form.getValues(name),
    write(name, value) {
      form.setValue(name, value, { shouldDirty: true, shouldTouch: true })
    },
    focus: name => form.setFocus(name),
    error(name, message) {
      if (message) form.setError(name, { type: 'voice', message })
      else if (form.getFieldState(name).error?.type === 'voice') form.clearErrors(name)
    },
    validate: name => form.trigger(name, { shouldFocus: true }),
  }
}
