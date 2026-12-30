'use client';

import type { BugasuraIssue, BugasuraUser } from '@/lib/types';
import { AvatarCircle } from './issue-icons';

interface TeamViewProps {
  members: BugasuraUser[];
  teamMembers: BugasuraUser[];
  issues: BugasuraIssue[];
  teamName?: string;
}

export function TeamView({ members, teamMembers, issues, teamName }: TeamViewProps) {
  const list = members.length > 0 ? members : teamMembers;

  return (
    <div className="board-scroll flex-1 overflow-y-auto p-4 lg:p-6 bg-white">
      <div className="mx-auto max-w-4xl">
        <div className="pb-5 border-b border-[#EBECF0]">
          <h1 className="text-xl font-bold text-[#172B4D]">Team members</h1>
          <p className="mt-1 text-sm text-[#626F86]">
            {list.length} {list.length === 1 ? 'member' : 'members'} in {teamName || 'this workspace'}.
          </p>
        </div>

        {list.length === 0 ? (
          <div className="mt-10 rounded-lg border border-dashed border-[#CFD5DC] p-10 text-center text-sm text-[#626F86]">
            No team members returned by Bugasura for this project.
          </div>
        ) : (
          <div className="mt-5 overflow-hidden rounded-lg border border-[#E2E5E9]">
            <table className="w-full border-collapse text-left">
              <thead className="bg-[#F7F8F9] border-b border-[#E2E5E9] text-xs font-semibold text-[#44546F]">
                <tr>
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5 text-right">Assigned issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBECF0] text-sm">
                {list.map((member) => {
                  const assignedCount = issues.filter((issue) =>
                    (issue.assignees || []).some(
                      (a) => Number(a.user_id) === Number(member.user_id)
                    )
                  ).length;
                  const role =
                    member.is_owner === 1
                      ? 'Owner'
                      : member.is_admin === 1 || member.is_team_admin === 1
                        ? 'Admin'
                        : 'Member';
                  return (
                    <tr key={member.user_id} className="hover:bg-[#F7F8F9]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <AvatarCircle name={member.name} email={member.email_id} size="md" />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#172B4D]">
                              {member.name || member.email_id}
                            </p>
                            <p className="truncate text-xs text-[#626F86]">{member.email_id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#44546F]">{role}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-[#44546F] tabular-nums">
                        {assignedCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
