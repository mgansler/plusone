import { Button } from '@mui/material'
import { useMutation } from '@tanstack/react-query'

import type { PullRequest } from '@github-pipeline-status/schema'
import { EnablePullRequestAutoMergeDocument } from '@github-pipeline-status/schema'

import { useOctokit } from '../octokit-provider/octokit-provider'

type EnableAutoMergeProps = {
  pullRequestId: PullRequest['id']
}

export function EnableAutoMerge({ pullRequestId }: EnableAutoMergeProps) {
  const octokit = useOctokit()
  const { mutate } = useMutation({
    mutationKey: ['pr-approval'],
    mutationFn: () => octokit.graphql(EnablePullRequestAutoMergeDocument, { pullRequestId }),
  })

  const approve = () => {
    console.log('enable auto merge', { pullRequestId })
    mutate()
  }

  return <Button onClick={approve}>Enable Auto Merge</Button>
}
