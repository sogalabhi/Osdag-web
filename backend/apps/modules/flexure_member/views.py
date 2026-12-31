"""
Flexure Member ViewSet - Routes to sub-module services
Uses URL slug (not POST body) to find the correct service
Handles guest mode and optional project_id saving
"""
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from osdag_core.Common import (
    KEY_DISP_FLEXURE, KEY_DISP_FLEXURE2, KEY_DISP_FLEXURE4, KEY_DISP_PLATE_GIRDER_WELDED,
)
from .registry import FlexureMemberRegistry
from apps.core.utils.module_helpers import (
    handle_design_request,
    trigger_async_design,
    trigger_async_report
)
from rest_framework import status
from apps.core import catalog
from apps.core.models import CustomMaterials
from apps.sections.options_merge import merge_user_sections_into_options
from apps.core.utils.api_errors import error_response, internal_error_response


# Mapping from flexure-member submodule slug to report module_id
FLEXURE_REPORT_MODULE_ID_MAP = {
    "simply-supported-beam": KEY_DISP_FLEXURE,
    "purlin": KEY_DISP_FLEXURE4,
    "on-cantilever": KEY_DISP_FLEXURE2,
    "plate-girder": KEY_DISP_PLATE_GIRDER_WELDED,
}

# design accepts any registry-resolvable slug unless restricted — reuse the
# same allowlist options() already serves data for. FlexureMemberViewSet's
# registered slugs already matched its options() allowlist exactly (the
# positive counter-example the finding names), so this doesn't change
# behavior here — it's applied for consistency with the other 5 ViewSets and
# as a guard against future drift.
FLEXURE_MEMBER_ALLOWED_SLUGS = frozenset(FLEXURE_REPORT_MODULE_ID_MAP.keys())


class FlexureMemberViewSet(viewsets.ViewSet):
    """
    Generic ViewSet that routes to specific sub-module services based on URL slug.
    Supports guest mode and optional project_id saving for authenticated users.
    """
    permission_classes = [AllowAny]  # Allow both authenticated and guest users
    
    @action(detail=False, methods=['post'], url_path='(?P<submodule_slug>[^/.]+)/design')
    def design(self, request, submodule_slug=None):
        """
        POST /api/modules/flexure-member/{submodule_slug}/design/
        Asynchronously runs calculation task.
        """
        ServiceClass = FlexureMemberRegistry.get_service_by_slug_or_404(submodule_slug, FLEXURE_MEMBER_ALLOWED_SLUGS)
        return trigger_async_design('flexure-member', submodule_slug, ServiceClass, request)
    
    @action(detail=False, methods=['get'], url_path='(?P<submodule_slug>[^/.]+)/options')
    def options(self, request, submodule_slug=None):
        """
        GET /api/modules/flexure-member/{submodule_slug}/options/

        Returns dropdown/options data for flexural sub-modules.
        """
        slug = submodule_slug

        # ---- Common Helpers ---- #

        def material_list():
            mats = catalog.rows("Material")
            if hasattr(request, "user") and request.user.is_authenticated:
                mats += list(CustomMaterials.objects.filter(user=request.user).values())
            mats.append({"id": -1, "Grade": "Custom"})
            return mats

        def beam_list():
            return catalog.designations("Beams")

        def column_list():
            return catalog.designations("Columns")

        support_types = [
            {'value': 'Laterally Supported', 'label': 'Laterally Supported'},
            {'value': 'Laterally Unsupported', 'label': 'Laterally Unsupported'}
        ]

        restraint_types = [
            {'value': 'Fixed', 'label': 'Fixed'},
            {'value': 'Free', 'label': 'Free'}
        ]

        try:
            # -------------------------------
            # Simply Supported Beam
            # -------------------------------
            if slug == 'simply-supported-beam':
                data = {
                    'beamList': beam_list(),
                    'columnList': column_list(),  # Optional if profile switch supported
                    'sectionProfileList': ["Beams and Columns"],
                    'materialList': material_list(),
                    'supportTypeList': support_types,
                    'torsionalRestraintList': restraint_types,
                    'warpingRestraintList': restraint_types,
                }
                return Response(
                    merge_user_sections_into_options(request, data),
                    status=status.HTTP_200_OK,
                )
            if slug == 'purlin':
                data = {
                    'beamList': beam_list(),
                    'columnList': column_list(),
                    'sectionProfileList': ["Beams and Columns"],
                    'materialList': material_list(),
                    'supportTypeList': support_types,
                    'torsionalRestraintList': restraint_types,
                    'warpingRestraintList': restraint_types,
                }
                return Response(
                    merge_user_sections_into_options(request, data),
                    status=status.HTTP_200_OK,
                )
            if slug == 'on-cantilever':
                cantilever_support_types = [
                    {'value': 'Major Laterally Supported', 'label': 'Major Laterally Supported'},
                    {'value': 'Minor Laterally Unsupported', 'label': 'Minor Laterally Unsupported'},
                    {'value': 'Major Laterally Unsupported', 'label': 'Major Laterally Unsupported'},
                ]
                data = {
                    'beamList': beam_list(),
                    'columnList': column_list(),
                    'sectionProfileList': ["Beams and Columns"],
                    'materialList': material_list(),
                    'supportTypeList': cantilever_support_types,
                }
                return Response(
                    merge_user_sections_into_options(request, data),
                    status=status.HTTP_200_OK,
                )
            if slug == 'plate-girder':
                # Delegate to the plate girder service which provides
                # material list + plate/stiffener thickness lists for PSO.
                ServiceClass = FlexureMemberRegistry.get_service_by_slug(slug)
                if ServiceClass and hasattr(ServiceClass, 'get_options'):
                    data = ServiceClass.get_options(request)
                    return Response(
                        merge_user_sections_into_options(request, data),
                        status=status.HTTP_200_OK,
                    )
            return error_response('submodule_not_found', f'Sub-module {slug} not found', status.HTTP_404_NOT_FOUND)

        except Exception:
            return internal_error_response("Options for the flexure member module")
    
    @action(detail=False, methods=['post'], url_path='(?P<submodule_slug>[^/.]+)/report/generate-initial')
    def report_generate_initial(self, request, submodule_slug=None):
        """
        POST /api/modules/flexure-member/{submodule_slug}/report/generate-initial/
        Asynchronously runs LaTeX report generation task.
        """
        return trigger_async_report('flexure-member', submodule_slug, FLEXURE_REPORT_MODULE_ID_MAP, request)
